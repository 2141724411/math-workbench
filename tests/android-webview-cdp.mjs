#!/usr/bin/env node
// Android WebView 深度自动化（通过 adb forward + 原生 CDP WebSocket，直接驱动 WebView 内的 JS/DOM）
// 适用：debug 包（BuildConfig.DEBUG=true 自动开启 WebContentsDebugging，包名默认 .debug）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ART = path.join(ROOT, 'artifacts');
const SHOTS = path.join(ART, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const args = process.argv.slice(2);
function opt(name, def) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
}
const PKG = opt('--package', 'com.vincent.mathworkbench.debug');
const ADB_PORT = Number(opt('--port', '9333'));
const SERIAL = opt('--serial', process.env.ANDROID_SERIAL || '');
const FULL_TEST = !args.includes('--smoke-only');

function localSdk() {
  const p = path.join(ROOT, 'android/local.properties');
  if (!fs.existsSync(p)) return '';
  const l = fs.readFileSync(p, 'utf8').split(/\r?\n/).find(x => x.startsWith('sdk.dir='));
  return l ? l.slice(8).replace(/\\:/g, ':').trim() : '';
}
const ADB = process.env.ADB || path.join(process.env.ANDROID_HOME || localSdk(), 'platform-tools/adb');
function adb(a, opts = {}) {
  const full = [...(SERIAL ? ['-s', SERIAL] : []), ...a];
  return execFileSync(ADB, full, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

let ws = null, msgId = 0;
const pending = new Map();
let targetId = '';

function callCdp(method, params = {}, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP 超时: ${method}`)); }, timeoutMs);
    pending.set(id, {
      resolve: v => { clearTimeout(timer); resolve(v); },
      reject: e => { clearTimeout(timer); reject(e); }
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function getPageTarget(retries = 60) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${ADB_PORT}/json/list`);
      const list = await res.json();
      const t = list.find(x => x.type === 'page' && String(x.url).includes('appassets.androidplatform.net'))
             || list.find(x => x.type === 'page' && x.webSocketDebuggerUrl);
      if (t && t.webSocketDebuggerUrl) return t;
    } catch { /* devtools socket 尚未就绪 */ }
    await sleep(1500);
  }
  throw new Error('未找到可连接的 WebView 页面 target（确认是 debug 包且 WebContentsDebugging 已开启）');
}

async function connect() {
  if (ws) { try { ws.close(); } catch {} ws = null; }
  const t = await getPageTarget();
  targetId = t.id;
  ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = e => reject(new Error('WebSocket 连接失败')); });
  const rejectAll = reason => {
    for (const [id, p] of pending) { pending.delete(id); p.reject(new Error(reason)); }
  };
  ws.onclose = () => rejectAll('CDP WebSocket 已关闭（目标页重载或渲染进程重建）');
  ws.onerror = () => rejectAll('CDP WebSocket 异常');
  ws.onmessage = ev => {
    let m;
    try { m = JSON.parse(String(ev.data)); } catch { return; }
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      if (m.error) p.reject(new Error(m.error.message || JSON.stringify(m.error)));
      else p.resolve(m.result);
    }
  };
  await callCdp('Runtime.enable', {}, 12000);
  await callCdp('Page.enable', {}, 12000);
}

async function connectRobust(label = '', attempts = 12) {
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const pid = adb(['shell', 'pidof', PKG]).trim().split(/\s+/)[0];
      if (!pid) throw new Error(`包 ${PKG} 进程不存在`);
      adb(['forward', `tcp:${ADB_PORT}`, `localabstract:webview_devtools_remote_${pid}`]);
      await connect();
      return;
    } catch (e) {
      lastErr = e;
      try { ws?.close(); } catch {}
      ws = null;
      await sleep(2000);
    }
  }
  throw new Error(`CDP 连接重试耗尽（${label}）：${lastErr?.message || lastErr}`);
}

async function evalJs(expression, timeoutMs = 60000) {
  const r = await callCdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, timeoutMs);
  if (r.exceptionDetails) {
    throw new Error('页面 JS 异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  }
  return r.result?.value;
}

async function waitReady(label, timeoutSec = 120) {
  const start = Date.now();
  while ((Date.now() - start) < timeoutSec * 1000) {
    try {
      const ready = await evalJs('window.__V4_READY__ === true', 10000);
      if (ready) {
        await evalJs(`(() => { const b = document.querySelector('.intro-actions .btn.primary'); if (b) b.click(); return true; })()`);
        await sleep(500);
        console.log(`[PASS] ${label} 应用就绪`);
        return;
      }
    } catch { /* 页面导航/重载中 */ }
    await sleep(1500);
  }
  throw new Error(`${label} 等待 __V4_READY__ 超时`);
}

async function screenshot(name) {
  const r = await callCdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, 60000);
  const p = path.join(SHOTS, name);
  fs.writeFileSync(p, Buffer.from(r.data, 'base64'));
  console.log(`[SHOT] ${p}`);
  return p;
}

async function launchAndAttach(label) {
  await connectRobust(label);
}

const report = { package: PKG, pass: false, checks: [], details: {} };
function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
}

try {
  adb(['logcat', '-c']);
  adb(['shell', 'am', 'force-stop', PKG]);
  adb(['shell', 'am', 'start', '-n', `${PKG}/com.vincent.mathworkbench.MainActivity`]);
  await sleep(3000);
  await launchAndAttach('initial');
  await waitReady('首次启动');

  const base = await evalJs(`(() => ({
    href: location.href, origin: location.origin,
    transport: window.__v4Route?.transport,
    hasBridge: typeof window.MathCoreAndroid !== 'undefined',
    bridgeDispatch: typeof window.MathCoreAndroid?.dispatch
  }))()`);
  report.details.base = base;
  check('WebView 从 appassets 虚拟源加载', base.origin === 'https://appassets.androidplatform.net', base);
  check('原生桥 MathCoreAndroid.dispatch 已注入', base.hasBridge && base.bridgeDispatch === 'function', base);

  if (FULL_TEST) {
    check('核心计算走 JNI libmathcore.so（非 WASM 回退）', base.transport === 'jni-libmathcore-so', base.transport);

    // JNI UTF-16 ↔ 标准 UTF-8（代理对）往返测试
    const jniRound = await evalJs(`(() => {
      const note = 'JNI代理对🚀📌测试€数学';
      window.MathCoreAndroid.dispatch(JSON.stringify({ method: 'setNote', params: { id: '2', text: note } }));
      const st = JSON.parse(window.MathCoreAndroid.dispatch(JSON.stringify({ method: 'getState', params: {} })));
      return { note, got: st.ok ? st.data.notes['2'] : st, rawOk: st.ok };
    })()`);
    report.details.jniRound = jniRound;
    check('JNI 桥 emoji/多字节 UTF-8 笔记往返无损', jniRound.rawOk && jniRound.got === jniRound.note, jniRound);

    // 在 Android WebView 内模拟 v2_* 旧数据迁移（先清 IDB 与 localStorage 再种 legacy 键）
    await evalJs(`(async () => {
      await new Promise(res => { const r = indexedDB.deleteDatabase('math-workbench-v4'); r.onsuccess = r.onerror = r.onblocked = res; });
      localStorage.clear();
      const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      put('v2_mastered', ['0-0', '0-1', '1-2']);
      put('v2_records', { '5': { ok: true, time: 1700000000000 } });
      put('v2_wrong', ['6']);
      put('v2_notes', { '6': 'WebView迁移笔记 🧮' });
      put('v2_theme', 'light');
      return true;
    })()`);
    await evalJs('location.reload(); true').catch(() => {});
    await sleep(2500);
    await connectRobust('reload-after-legacy');
    await waitReady('清库后 legacy 迁移启动');
    await sleep(1500);
    const mig = await evalJs(`(() => {
      const s = JSON.parse(localStorage.getItem('v4_state_backup') || 'null');
      return s ? { mastered: Object.keys(s.mastered || {}), notes: s.notes, wrong: s.wrong } : null;
    })()`);
    report.details.webviewMigration = mig;
    check('Android WebView 内 v2_* 迁移：掌握键、错题、中文 emoji 笔记全部保留',
      mig && mig.mastered.length === 3 && mig.wrong.includes('6') && mig.notes['6'] === 'WebView迁移笔记 🧮', mig);

    // 1.5 洛必达与公式渲染
    await evalJs(`document.querySelector('[data-nav="study"]')?.click(); true`);
    await sleep(1500);
    const toc = await evalJs(`document.querySelector('.study-toc')?.innerText || ''`);
    check('Android 自学课堂包含 1.5 洛必达专节目录', toc.includes('1.5') && toc.includes('洛必达'), toc.replace(/\s+/g, ' '));
    await screenshot('android-lhopital.png');

    await evalJs(`document.querySelector('[data-nav="formula"]')?.click(); true`);
    await sleep(1800);
    const fx = await evalJs(`({ katex: document.querySelectorAll('.katex').length, err: document.querySelectorAll('.katex-error').length })`);
    check('Android 公式速查 KaTeX 渲染且无 katex-error', fx.katex > 0 && fx.err === 0, fx);
    await screenshot('android-formula.png');

    // 网络隔离：同源 content 200，外部网络必须被 403 拦截（即使模拟器有网也不能穿透）
    await sleep(1500);
    const net = await evalJs(`(async () => {
      let localStatus = 0, extResult = '';
      try { const r = await fetch('./content/core.json'); localStatus = r.status; } catch (e) { localStatus = -1; }
      try { const r = await fetch('https://example.com/'); extResult = 'status:' + r.status; } catch (e) { extResult = 'blocked:' + e.name; }
      return { localStatus, extResult };
    })()`, 30000);
    report.details.networkIsolation = net;
    check('应用内本地资源可访问，外部 http(s) 请求被 403/拒绝（非 200 穿透）', net.localStatus === 200 && (net.extResult === 'status:403' || net.extResult.startsWith('blocked:')), net);

    // 做题 → 强杀进程 → 重启验证持久化（IDB + localStorage 同源存储）
    await evalJs(`document.querySelector('[data-nav="bank"]')?.click(); true`);
    await sleep(1500);
    await evalJs(`document.querySelector('.q-card .q-opt')?.click(); true`);
    await sleep(2000);
    const beforeKill = await evalJs(`Object.keys(JSON.parse(localStorage.getItem('v4_state_backup')||'{}').records||{}).length`);
    check('Android WebView 内做题并写入持久化存储', beforeKill >= 1, beforeKill);

    adb(['shell', 'am', 'force-stop', PKG]);
    await sleep(1500);
    adb(['shell', 'am', 'start', '-n', `${PKG}/com.vincent.mathworkbench.MainActivity`]);
    await sleep(3000);
    await launchAndAttach('after-restart');
    await waitReady('强杀后重启');
    await sleep(1200);
    const afterRestart = await evalJs(`(() => {
      const s = JSON.parse(localStorage.getItem('v4_state_backup')||'{}');
      return { records: Object.keys(s.records||{}).length, note6: s.notes?.['6'] || '', transport: window.__v4Route?.transport };
    })()`);
    report.details.afterRestart = afterRestart;
    check('强杀重启后做题记录与 emoji 笔记仍在，且仍走 JNI 通道',
      afterRestart.records >= 1 && afterRestart.note6 === 'WebView迁移笔记 🧮' && afterRestart.transport === 'jni-libmathcore-so', afterRestart);
    await screenshot('android-after-restart.png');
  }

  await sleep(1000);
  const logcat = adb(['logcat', '-d', '-t', '3000']);
  fs.writeFileSync(path.join(ART, 'android-webview-logcat.txt'), logcat);
  const fatalCount = (logcat.match(/FATAL EXCEPTION|Fatal signal/g) || []).length;
  report.details.logcatFatalCount = fatalCount;
  check('logcat 无 Java 崩溃或 Native SIGSEGV/SIGABRT', fatalCount === 0, fatalCount);

  report.pass = report.checks.every(c => c.ok);
} catch (e) {
  report.error = String(e?.stack || e);
  report.pass = false;
  console.error('[ANDROID CDP ERROR]', e);
} finally {
  try { ws?.close(); } catch {}
}

fs.writeFileSync(path.join(ART, 'android-webview-cdp-report.json'), JSON.stringify(report, null, 2));
console.log(`\nAndroid WebView CDP 结果：${report.pass ? '全部通过' : '存在失败项'} → artifacts/android-webview-cdp-report.json`);
process.exit(report.pass ? 0 : 1);
