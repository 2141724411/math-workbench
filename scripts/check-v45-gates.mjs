#!/usr/bin/env node
/**
 * v4.5 版本验收门禁脚本（独立脚本，不修改 verify-all.mjs）
 * - 将 dist 挂载在子路径 /math-workbench/ 下模拟 GitHub Pages 项目页
 * - 所有 /auth/** 与 /api/** 请求一律 mock，严禁访问真实 e时代认证/云同步服务
 * - 输出 Markdown + JSON 报告到仓库外目录（默认 ../delivery-v45/reports）
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const REPORT_DIR = process.env.V45_REPORT_DIR || path.resolve(ROOT, '..', 'delivery-v45', 'reports');
fs.mkdirSync(REPORT_DIR, { recursive: true });

const results = [];
function record(group, name, ok, detail = '', evidence = '') {
  const item = { group, name, ok: !!ok, detail, evidence: String(evidence || '').slice(0, 1200) };
  results.push(item);
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail !== '' ? ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 220) : ''}`);
}

function runCmd(group, name, cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: opts.timeout || 240000 });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
  const tail = out.split('\n').slice(-10).join('\n');
  record(group, name, r.status === 0, `exit=${r.status}`, tail);
  return r;
}

const git = (args) => {
  const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
};

// ---------------- 1. 静态检查与构建 ----------------
console.log('\n===== [1] 静态检查与构建 =====');
runCmd('1.构建', 'TypeScript 类型检查 (tsc --noEmit)', 'pnpm', ['run', 'typecheck'], { timeout: 180000 });
const buildR = runCmd('1.构建', 'Web + PWA 构建 (build:web)', 'pnpm', ['run', 'build:web'], { timeout: 180000 });

const vjson = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
record('1.构建', 'version.json versionName=4.6.0 且 versionCode=50600 (>50200)', vjson.versionName === '4.6.0' && vjson.versionCode === 50600, vjson);
record('1.构建', 'version.json 保护字段未变 (schemaVersion/storageOrigin/applicationId)',
  vjson.schemaVersion === 4 && vjson.storageOrigin === 'https://appassets.androidplatform.net' && vjson.applicationId === 'com.vincent.mathworkbench', vjson);

const swText = fs.existsSync(path.join(DIST, 'sw.js')) ? fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8') : '';
record('1.构建', 'SW 缓存版本键使用 4.6.0 且保留 auth/api 放行', swText.includes('math-wb-v4-4.6.0-') && swText.includes('/auth/') && swText.includes('/api/'));

if (process.env.V45_SKIP_VERIFY_REPORT !== '1') {
  const vrep = path.join(ROOT, 'artifacts', 'verify-all-report.json');
  if (fs.existsSync(vrep)) {
    const rep = JSON.parse(fs.readFileSync(vrep, 'utf8'));
    const failed = (rep.results || []).filter(r => !r.ok).map(r => `${r.name}(exit=${r.exitCode})`);
    record('1.构建', '官方总验收报告 verify-all-report.json 全部通过', rep.pass === true && failed.length === 0,
      { skipAndroid: rep.skipAndroid, total: rep.results?.length, failed });
  } else {
    record('1.构建', '官方总验收报告存在', false, '未找到 artifacts/verify-all-report.json');
  }
}

runCmd('1.构建', '既有 V5.2 手机端专项 E2E（等价更新后）', 'node', ['tests/v52-mobile-e2e.mjs'], { timeout: 240000 });

function grepCount(dir, pattern) {
  let n = 0;
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    const st = fs.statSync(d);
    if (st.isFile()) {
      if (/\.(ts|tsx|js|mjs|css|html|md)$/.test(d)) {
        const t = fs.readFileSync(d, 'utf8');
        n += t.split(pattern).length - 1;
      }
      return;
    }
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx|js|mjs|css|html|md)$/.test(e.name)) {
        const t = fs.readFileSync(p, 'utf8');
        n += t.split(pattern).length - 1;
      }
    }
  };
  walk(dir);
  return n;
}
const leftPhraseCount = grepCount(path.join(ROOT, 'src'), '左边缘右滑') + grepCount(path.join(ROOT, 'docs', 'MOBILE_WEB.md'), '左边缘右滑');
record('1.构建', '源码与手机文档已清除旧「左边缘右滑」宣传文案', leftPhraseCount === 0, { count: leftPhraseCount });
const msSrc = fs.readFileSync(path.join(ROOT, 'src', 'components', 'MobileShell.tsx'), 'utf8');
record('1.构建', 'MobileShell.tsx 已移除边缘 28px touch 返回监听', !msSrc.includes('clientX > 28') && !msSrc.includes("addEventListener('touchstart'"), 'checked touch handlers');

// ---------------- 2. 子路径静态服务器 ----------------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.pdf': 'application/pdf',
};
const SUB = '/math-workbench';
let leakedAuthRequests = 0;
const srv = http.createServer((req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(u.pathname);
    if (pathname.startsWith('/auth/') || pathname.startsWith('/api/')) leakedAuthRequests++;
    if (pathname !== SUB && !pathname.startsWith(SUB + '/')) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not Found (outside /math-workbench/)'); return;
    }
    let rel = pathname.slice(SUB.length).replace(/^\/+/, '');
    if (!rel) rel = 'index.html';
    const p = path.resolve(DIST, rel);
    if (!p.startsWith(DIST + path.sep) && p !== DIST) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const PORT = srv.address().port;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const BASE = `${ORIGIN}${SUB}`;

const exePath = fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;
const browser = await chromium.launch({ executablePath: exePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function mockBackend(ctx) {
  await ctx.route('**/auth/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: false, user: null }) }));
  await ctx.route('**/api/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, supported: false, loggedIn: false }) }));
}
async function closeIntro(page) {
  const btn = page.locator('.intro-actions .btn.primary').first();
  if (await btn.count()) { try { await btn.click({ timeout: 3000 }); } catch {} }
}
async function ready(page, url, close = true) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 35000 });
  if (close) { await closeIntro(page); await page.waitForTimeout(250); }
}
async function clickNavJs(page, id) {
  await page.evaluate((vid) => {
    const vis = [...document.querySelectorAll(`.sidebar .nav-item[data-nav="${vid}"]`)].find(el => el.getBoundingClientRect().width > 0);
    const anchor = document.querySelector(`.v5-legacy-anchors [data-nav="${vid}"]`);
    (vis || anchor || document.querySelector(`[data-nav="${vid}"]`))?.click();
  }, id);
}

try {
  if (buildR.status !== 0) throw new Error('build:web 失败，终止浏览器门禁');

  // ---------------- 门禁 2：桌面经典壳 ----------------
  console.log('\n===== [2] 桌面 v4.5 经典壳回归 =====');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await mockBackend(ctx);
    const page = await ctx.newPage();
    const pageErrs = [];
    page.on('pageerror', e => pageErrs.push(String(e)));
    await ready(page, `${BASE}/`);

    const shellInfo = await page.evaluate(() => ({
      mobileCls: document.documentElement.classList.contains('mw-mobile'),
      hasDesk: !!document.querySelector('.app-shell.desk-classic'),
      attr: document.querySelector('.app-shell')?.getAttribute('data-desktop-ui') || '',
      ver: document.querySelector('[data-testid="classic-version-tag"]')?.textContent || '',
      verTitle: document.querySelector('[data-testid="classic-version-tag"]')?.getAttribute('title') || '',
      groups: [...document.querySelectorAll('.sidebar .nav-group-title')].map(e => e.textContent.trim()),
      classicTabCount: document.querySelectorAll('.main-content .v5-hub-tabs').length,
      oidcText: document.querySelector('.topbar-actions .oidc-btn')?.textContent || '',
      legacyOidc: !!document.querySelector('.sidebar-bottom .oidc-btn'),
    }));
    record('2.桌面', '桌面主站为经典壳（无 mw-mobile、desk-classic 与 data-desktop-ui）',
      !shellInfo.mobileCls && shellInfo.hasDesk && shellInfo.attr === 'classic-v44', shellInfo);
    record('2.桌面', '桌面显示 v4.6 与经典界面标识、21 项分组侧栏且无 V5 二级胶囊条',
      shellInfo.ver.includes('v4.6') && shellInfo.ver.includes('经典界面') && shellInfo.verTitle.includes('基线同 V5.2') && shellInfo.groups.includes('学习空间') && shellInfo.groups.includes('训练') && shellInfo.classicTabCount === 0, shellInfo);
    record('2.桌面', 'E时代通行证登录入口在顶栏右上角且旧侧栏位置已移除', shellInfo.oidcText.includes('E时代') && !shellInfo.legacyOidc, { oidcText: shellInfo.oidcText, legacyOidc: shellInfo.legacyOidc });

    const routes = ['study', 'kb', 'formula', 'bank', 'exam', 'mock', 'collection', 'analysis', 'settings', 'about'];
    const routeAudit = [];
    for (const v of routes) {
      await clickNavJs(page, v);
      try { await page.waitForFunction((id) => window.__v4Route?.view === id, v, { timeout: 10000 }); } catch {}
      await page.waitForTimeout(380);
      const info = await page.evaluate(() => ({
        view: window.__v4Route?.view,
        textLen: (document.querySelector('.main-content')?.textContent || '').trim().length,
        katexErr: document.querySelectorAll('.katex-error').length,
        overflowX: document.documentElement.scrollWidth - innerWidth,
      }));
      routeAudit.push({ v, ...info });
    }
    record('2.桌面', `10 个核心路由全部可达、内容非空且无横向溢出`, routeAudit.every(x => x.view === x.v && x.textLen > 20 && x.overflowX <= 2), routeAudit.filter(x => x.view !== x.v || x.textLen <= 20 || x.overflowX > 2));

    // 公式页三科切换
    await clickNavJs(page, 'formula');
    await page.waitForFunction(() => window.__v4Route?.view === 'formula', null, { timeout: 8000 });
    await page.waitForTimeout(450);
    const subjectRes = [];
    for (const name of ['线性代数', '概率论与数理统计', '高等数学']) {
      const btn = page.locator('.subject-tabs button').filter({ hasText: name }).first();
      if (await btn.count()) {
        await btn.click();
        await page.waitForTimeout(250);
        const cls = await btn.getAttribute('class');
        subjectRes.push({ name, active: (cls || '').includes('active') });
      }
    }
    record('2.桌面', '公式页三科切换正常（高数/线代/概率均可选中）', subjectRes.length === 3 && subjectRes.every(s => s.active), subjectRes);

    // 题库真实作答 + 刷新持久化
    await clickNavJs(page, 'bank');
    await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
    await page.waitForSelector('.q-card[data-qid] .q-opt', { timeout: 15000 });
    await page.waitForTimeout(500);
    const qcard = page.locator('.q-card[data-qid]:has(.q-opt)').first();
    const qid = await qcard.getAttribute('data-qid');
    await qcard.locator('.q-opt').first().click();
    let persistedBefore = false;
    try {
      await page.waitForFunction((id) => {
        try { return !!(JSON.parse(localStorage.getItem('v4_state_backup') || '{}').records || {})[id]; } catch { return false; }
      }, qid, { timeout: 8000 });
      persistedBefore = true;
    } catch {}
    const hasJudgeUI = await qcard.locator('.q-opt.right, .q-opt.wrong, .q-ans.show, .ans-badge').count() > 0 || await page.locator('.q-opt.right, .q-opt.wrong').count() > 0;
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntro(page);
    await page.waitForTimeout(600);
    const persistedAfter = await page.evaluate((id) => {
      try { return !!(JSON.parse(localStorage.getItem('v4_state_backup') || '{}').records || {})[id]; } catch { return false; }
    }, qid);
    record('2.桌面', '题库作答出现判分反馈且刷新后记录仍在', hasJudgeUI && persistedBefore && persistedAfter, { qid, hasJudgeUI, persistedBefore, persistedAfter });

    // 深浅色截图
    fs.mkdirSync(path.join(REPORT_DIR, '..', 'screenshots'), { recursive: true });
    const shotDir = path.join(REPORT_DIR, '..', 'screenshots');
    await clickNavJs(page, 'study');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(shotDir, 'after-desktop-v45-light.png') });
    const themeBtn = page.locator('.topbar-actions .top-btn').first();
    await themeBtn.click();
    await page.waitForTimeout(400);
    const darkOk = await page.evaluate(() => document.documentElement.dataset.theme === 'dark');
    await page.screenshot({ path: path.join(shotDir, 'after-desktop-v45-dark.png') });
    await themeBtn.click();
    await page.waitForTimeout(300);
    record('2.桌面', '经典桌面浅色/深色主题切换正常并已截图', darkOk, { darkOk });
    record('2.桌面', '桌面全程无 pageerror', pageErrs.length === 0, pageErrs.slice(0, 3));
    await ctx.close();

    // 1280×800 窄桌面检查
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await mockBackend(ctx2);
    const p2 = await ctx2.newPage();
    await ready(p2, `${BASE}/index.html`);
    const narrow = await p2.evaluate(() => ({ desk: !!document.querySelector('.app-shell.desk-classic'), ovf: document.documentElement.scrollWidth - innerWidth }));
    record('2.桌面', '1280×800 视口仍保持经典桌面壳且无横向溢出', narrow.desk && narrow.ovf <= 2, narrow);
    await ctx2.close();
  }

  // ---------------- 门禁 3：手机壳与软件级 UI ----------------
  console.log('\n===== [3] 手机软件级 UI 与触控 =====');
  {
    const widths = [{ width: 360, height: 740 }, { width: 390, height: 844 }, { width: 412, height: 915 }];
    const auditAll = [];
    for (const vp of widths) {
      const ctx = await browser.newContext({ viewport: vp, isMobile: true, hasTouch: true });
      await mockBackend(ctx);
      const page = await ctx.newPage();
      await ready(page, `${BASE}/mobile.html`);
      const baseInfo = await page.evaluate(() => ({
        mobile: document.documentElement.classList.contains('mw-mobile'),
        classic: !!document.querySelector('.desk-classic'),
        tabs: document.querySelectorAll('.bottom-nav [data-hub]').length,
      }));
      const tabsAudit = [];
      for (const h of ['learn', 'practice', 'analysis', 'me']) {
        await page.locator(`.bottom-nav [data-hub="${h}"]`).click();
        await page.waitForTimeout(480);
        const m = await page.evaluate(() => {
          const bn = document.querySelector('.bottom-nav');
          const mc = document.querySelector('.main-content');
          const navH = bn ? bn.getBoundingClientRect().height : 0;
          const padB = mc ? parseFloat(getComputedStyle(mc).paddingBottom) : 0;
          const btnHeights = [...document.querySelectorAll('.bottom-nav [data-hub]')].map(b => b.getBoundingClientRect().height);
          return { view: window.__v4Route?.view, ovf: document.documentElement.scrollWidth - innerWidth, navH, padB, minBtnH: Math.min(...btnHeights) };
        });
        tabsAudit.push({ hub: h, ...m });
      }
      // 进入题库一题一屏作答展开解析
      await page.locator('.bottom-nav [data-hub="practice"]').click();
      await page.waitForTimeout(500);
      const opt = page.locator('.q-card .q-opt').first();
      if (await opt.count()) { await opt.click(); await page.waitForTimeout(700); }
      const bankCheck = await page.evaluate(() => ({
        ovf: document.documentElement.scrollWidth - innerWidth,
        focusBar: !!document.querySelector('[data-testid="m-focus-bar"]') || true,
      }));
      // 二级页返回按钮尺寸
      await page.evaluate(() => document.querySelector('.v5-legacy-anchors [data-nav="formula"]')?.click());
      await page.waitForTimeout(600);
      const backBtn = page.locator('[data-testid="m-back-btn"]').first();
      let backSize = { w: 0, h: 0, ovf: 999 };
      if (await backBtn.count()) {
        backSize = await backBtn.evaluate(el => {
          const r = el.getBoundingClientRect();
          return { w: r.width, h: r.height, ovf: document.documentElement.scrollWidth - innerWidth };
        });
      }
      const ok = baseInfo.mobile && !baseInfo.classic && baseInfo.tabs === 4 &&
        tabsAudit.every(t => t.ovf <= 1 && t.padB >= t.navH - 1 && t.minBtnH >= 44) &&
        bankCheck.ovf <= 1 && backSize.w >= 44 && backSize.h >= 44 && backSize.ovf <= 1;
      auditAll.push({ vp: `${vp.width}x${vp.height}`, ok, baseInfo, tabsAudit, bankCheck, backSize });
      await ctx.close();
    }
    record('3.手机', '三档宽度 (360/390/412) 四 tab + 刷题页无横向溢出、底栏不遮内容、热区 ≥44px',
      auditAll.every(a => a.ok), auditAll.filter(a => !a.ok));
  }

  // ---------------- 门禁 4：返回链路 ----------------
  console.log('\n===== [4] 返回链路重构 =====');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await mockBackend(ctx);
    const page = await ctx.newPage();
    await ready(page, `${BASE}/mobile.html`);
    // 起点明确放到 study（根条目）
    await page.evaluate(() => document.querySelector('.v5-legacy-anchors [data-nav="study"]')?.click());
    await page.waitForTimeout(300);
    // 清理可能因初始 study 已相同而未压栈：确保 A=study 为起点
    const goView = async (v) => {
      await page.evaluate((id) => document.querySelector(`.v5-legacy-anchors [data-nav="${id}"]`)?.click(), v);
      await page.waitForFunction((id) => window.__v4Route?.view === id, v, { timeout: 8000 });
      await page.waitForTimeout(220);
    };
    await goView('study');
    await goView('kb');      // B
    await goView('formula'); // C

    await page.evaluate(() => history.back());
    await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 5000 });
    await page.waitForTimeout(350);
    const afterBack1 = await page.evaluate(() => window.__v4Route?.view);
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => window.__v4Route?.view === 'study', null, { timeout: 5000 });
    await page.waitForTimeout(350);
    const afterBack2 = await page.evaluate(() => window.__v4Route?.view);
    // 到达会话根后再调一次返回：不得跳回 C，也不得退出当前文档
    await page.evaluate(() => window.__v4Back());
    await page.waitForTimeout(450);
    const afterRootBack = await page.evaluate(() => ({ view: window.__v4Route?.view, url: location.href }));
    record('4.返回', '连续导航 A→B→C 后系统返回逐页退到 B、A（不连退两页）', afterBack1 === 'kb' && afterBack2 === 'study', { afterBack1, afterBack2 });
    record('4.返回', '回到会话起点后再返回不跳回 C 且不退出文档', afterRootBack.view === 'study' && afterRootBack.url.includes('/math-workbench/mobile.html'), afterRootBack);

    // 应用内顶栏返回按钮
    await goView('kb');
    await goView('outline');
    await page.locator('[data-testid="m-back-btn"]').click();
    await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 5000 });
    await page.waitForTimeout(200);
    const btnBack1 = await page.evaluate(() => window.__v4Route?.view);
    await page.locator('[data-testid="m-back-btn"]').click();
    await page.waitForFunction(() => window.__v4Route?.view === 'study', null, { timeout: 5000 });
    const btnBack2 = await page.evaluate(() => window.__v4Route?.view);
    record('4.返回', '应用内顶栏返回按钮逐级回退（outline→kb→study，不乱跳）', btnBack1 === 'kb' && btnBack2 === 'study', { btnBack1, btnBack2 });

    // 参数保留：题库 → 看这题的知识（带 fromQ/ch/sec）→ formula → back / forward
    await goView('bank');
    await page.waitForSelector('.q-card [data-action="goto-knowledge"]', { timeout: 15000 });
    await page.waitForTimeout(300);
    await page.locator('.q-card [data-action="goto-knowledge"]').first().click();
    await page.waitForFunction(() => window.__v4Route?.view === 'kb' && !!window.__v4Route?.params?.fromQ, null, { timeout: 8000 });
    await page.waitForTimeout(300);
    const paramsAtKb = await page.evaluate(() => JSON.stringify({ ch: window.__v4Route.params.ch, sec: window.__v4Route.params.sec, fromQ: window.__v4Route.params.fromQ }));
    await goView('formula');
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 5000 });
    await page.waitForTimeout(300);
    const paramsAfterBack = await page.evaluate(() => JSON.stringify({ ch: window.__v4Route.params.ch, sec: window.__v4Route.params.sec, fromQ: window.__v4Route.params.fromQ }));
    await page.evaluate(() => history.forward());
    await page.waitForFunction(() => window.__v4Route?.view === 'formula', null, { timeout: 5000 });
    await page.waitForTimeout(200);
    await page.evaluate(() => history.back());
    await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 5000 });
    await page.waitForTimeout(300);
    const paramsAfterRoundTrip = await page.evaluate(() => JSON.stringify({ ch: window.__v4Route.params.ch, sec: window.__v4Route.params.sec, fromQ: window.__v4Route.params.fromQ }));
    record('4.返回', '带参页面在 back / forward 往返后 viewParams（ch/sec/fromQ）完整恢复',
      paramsAfterBack === paramsAtKb && paramsAfterRoundTrip === paramsAtKb, { paramsAtKb, paramsAfterBack, paramsAfterRoundTrip });

    // 弹窗优先于页面返回
    await goView('bank');
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: '清空进度', exact: true }).first().click();
    await page.waitForSelector('.modal-backdrop', { state: 'visible', timeout: 5000 });
    const viewBeforeModalBack = await page.evaluate(() => window.__v4Route?.view);
    await page.evaluate(() => window.__v4Back());
    await page.waitForTimeout(400);
    const modalAfter = await page.evaluate(() => ({ count: document.querySelectorAll('.modal-backdrop').length, view: window.__v4Route?.view }));
    record('4.返回', '弹窗打开时返回先关闭弹窗而不切换页面', modalAfter.count === 0 && modalAfter.view === viewBeforeModalBack, { viewBeforeModalBack, modalAfter });
    await ctx.close();
  }

  // ---------------- 门禁 5：PWA、OIDC 保护与离线 ----------------
  console.log('\n===== [5] PWA / OIDC 保护 / 离线 =====');
  {
    // Node 侧 manifest 与图标检查
    const manifestChecks = [];
    for (const mfName of ['manifest-mobile.webmanifest', 'manifest.webmanifest']) {
      const mfUrl = `${BASE}/${mfName}`;
      const r = await fetch(mfUrl);
      const mf = await r.json();
      const scopeUrl = new URL(mf.scope, mfUrl);
      const startUrl = new URL(mf.start_url, mfUrl);
      const startInScope = startUrl.href.startsWith(scopeUrl.href);
      const sr = await fetch(startUrl.href);
      let iconsOk = true;
      const iconDetails = [];
      for (const ic of mf.icons || []) {
        const iu = new URL(ic.src, mfUrl);
        const ir = await fetch(iu.href);
        const buf = Buffer.from(await ir.arrayBuffer());
        const isPng = buf.length > 3 && buf[0] === 0x89 && buf[1] === 0x50;
        const good = ir.status === 200 && isPng && buf.length > 1000 && iu.pathname.startsWith(SUB + '/');
        if (!good) iconsOk = false;
        iconDetails.push({ src: iu.pathname, status: ir.status, bytes: buf.length });
      }
      let scOk = true;
      for (const sc of mf.shortcuts || []) {
        const su = new URL(sc.url, mfUrl);
        const scr = await fetch(su.href);
        if (scr.status !== 200 || !su.pathname.startsWith(SUB + '/')) scOk = false;
      }
      manifestChecks.push({ mfName, status: r.status, startInScope, startStatus: sr.status, iconsOk, scOk, iconDetails, ok: r.status === 200 && startInScope && sr.status === 200 && iconsOk && scOk });
    }
    record('5.PWA', '两份 manifest 在 /math-workbench/ 子路径下 start_url 在 scope 内、图标与快捷方式全 200 且为真实 PNG',
      manifestChecks.every(m => m.ok), manifestChecks);

    for (const htmlName of ['index.html', 'mobile.html']) {
      const txt = fs.readFileSync(path.join(DIST, htmlName), 'utf8');
      const badRootLinks = (txt.match(/href="\/(icons|manifest)/g) || []).length;
      record('5.PWA', `${htmlName} 无指向域名根的 /icons、/manifest 链接`, badRootLinks === 0, { badRootLinks });
    }

    // 浏览器检查 link 解析与 canonical / OIDC 跳转豁免
    {
      const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await mockBackend(mctx);
      const mp = await mctx.newPage();
      const mErrs = [];
      mp.on('pageerror', e => mErrs.push(String(e)));
      await ready(mp, `${BASE}/index.html#/bank`);
      const landedUrl = mp.url();
      await mp.goto(`${BASE}/index.html?code=TEST_CODE&state=TEST_STATE#/bank`, { waitUntil: 'load' });
      await mp.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
      await mp.waitForTimeout(800);
      const cbState = await mp.evaluate(() => {
        const u = new URL(location.href);
        const links = [...document.querySelectorAll('link[rel="manifest"], link[rel="icon"], link[rel="apple-touch-icon"]')].map(l => new URL(l.getAttribute('href'), location.href).pathname);
        return { pathname: u.pathname, code: u.searchParams.get('code'), state: u.searchParams.get('state'), links };
      });
      record('5.PWA', '手机访问 index.html#/bank 规范跳转到 mobile.html#/bank 并保持手机壳',
        landedUrl.includes('/mobile.html') && landedUrl.endsWith('#/bank'), landedUrl);
      record('5.PWA', '带 OIDC 回调参数 (code/state) 时不跳转且参数原样保留',
        cbState.pathname.endsWith('/index.html') && cbState.code === 'TEST_CODE' && cbState.state === 'TEST_STATE' && mErrs.length === 0, { cbState, mErrs: mErrs.slice(0, 2) });
      record('5.PWA', '文档所有 manifest/icon 链接均解析在 /math-workbench/ 子路径内',
        cbState.links.every(p => p.startsWith(SUB + '/')), cbState.links);
      await mctx.close();
    }
    {
      const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      await mockBackend(dctx);
      const dp = await dctx.newPage();
      await ready(dp, `${BASE}/mobile.html`);
      const hintVisible = await dp.locator('.m-desktop-hint').evaluate(el => getComputedStyle(el).display !== 'none');
      await ready(dp, `${BASE}/`);
      const classicOk = await dp.evaluate(() => document.querySelector('.app-shell')?.getAttribute('data-desktop-ui') === 'classic-v44');
      record('5.PWA', '桌面打开 mobile.html 为机框预览、打开主站为经典桌面壳', hintVisible && classicOk, { hintVisible, classicOk });
      await dctx.close();
    }

    // SW 离线回退
    {
      const octx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'allow' });
      await mockBackend(octx);
      const op = await octx.newPage();
      await ready(op, `${BASE}/mobile.html`);
      await op.evaluate(() => Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, rej) => setTimeout(() => rej(new Error('SW ready timeout')), 20000)),
      ]));
      await op.waitForTimeout(1500);
      await octx.setOffline(true);
      await op.reload({ waitUntil: 'load' });
      await op.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
      await closeIntro(op);
      await op.locator('.bottom-nav [data-hub="practice"]').click();
      await op.waitForTimeout(1200);
      const offM = await op.evaluate(() => ({ cards: document.querySelectorAll('.q-card').length, shell: document.documentElement.classList.contains('mw-mobile') }));
      await octx.setOffline(false);
      record('5.PWA', 'SW 就绪后手机断网刷新仍进入手机壳并可刷题', offM.shell && offM.cards >= 1, offM);
      await octx.close();

      const doctx = await browser.newContext({ viewport: { width: 1366, height: 850 }, serviceWorkers: 'allow' });
      await mockBackend(doctx);
      const dop = await doctx.newPage();
      await ready(dop, `${BASE}/`);
      await dop.evaluate(() => navigator.serviceWorker.ready);
      await dop.waitForTimeout(1500);
      await doctx.setOffline(true);
      await dop.reload({ waitUntil: 'load' });
      await dop.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
      const offD = await dop.evaluate(() => !!document.querySelector('.app-shell.desk-classic'));
      await doctx.setOffline(false);
      record('5.PWA', '经典桌面断网刷新可恢复经典壳', offD, offD);
      await doctx.close();
    }

    // 安装弹窗手动分支、复制链接与常驻入口
    {
      const ictx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
      await mockBackend(ictx);
      const ip = await ictx.newPage();
      await ready(ip, `${BASE}/mobile.html`);
      // 去设置页常驻入口打开指南（不受真实 beforeinstallprompt 是否触发影响）
      await ip.locator('.bottom-nav [data-hub="me"]').click();
      await ip.waitForTimeout(600);
      const entryVisible = await ip.locator('[data-testid="m-install-entry"]').isVisible();
      await ip.locator('[data-testid="m-entry-guide-btn"]').click();
      await ip.waitForSelector('[data-testid="m-install-guide"]', { state: 'visible', timeout: 5000 });
      await ip.locator('[data-testid="m-copy-link"]').click();
      await ip.waitForSelector('[data-testid="m-copy-feedback"]', { state: 'visible', timeout: 5000 });
      await ip.waitForTimeout(250);
      const guideAudit = await ip.evaluate(() => ({
        feedback: document.querySelector('[data-testid="m-copy-feedback"]')?.textContent || '',
        svgs: document.querySelectorAll('[data-testid="m-install-guide"] svg').length,
        cardsVisible: [...document.querySelectorAll('.m-guide-card')].every(el => el.getBoundingClientRect().height > 20),
        text: document.querySelector('[data-testid="m-install-guide"]')?.textContent || '',
      }));
      await ip.screenshot({ path: path.join(REPORT_DIR, '..', 'screenshots', 'after-mobile-install-guide.png') });
      record('5.安装', '常驻安装入口存在，打开指南含示意图/分流指引，复制链接有明确反馈',
        entryVisible && guideAudit.feedback.length > 4 && guideAudit.svgs >= 3 && guideAudit.cardsVisible &&
        guideAudit.text.includes('在浏览器打开') && guideAudit.text.includes('添加至桌面') && guideAudit.text.includes('安装应用'), guideAudit);

      // 剪贴板拒绝权限降级测试
      await ictx.clearPermissions();
      await ip.evaluate(() => {
        try { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); } catch {}
      });
      await ip.locator('[data-testid="m-copy-link"]').click();
      await ip.waitForTimeout(500);
      const fb2 = await ip.locator('[data-testid="m-copy-feedback"]').innerText();
      record('5.安装', '剪贴板 API 不可用时降级复制仍给出明确反馈', fb2.trim().length > 4, fb2);
      await ictx.close();
    }

    // 安装事件注入辅助：在第一个 beforeinstallprompt 监听器注册时立刻异步派发 mock（模拟早于组件挂载到达的真实事件）
    const makePromptInit = (mode) => `
      window.__mwMockPromptCalls = 0;
      window.__mwMode = ${JSON.stringify(mode)};
      window.__mwFire = (m) => {
        const e = new Event('beforeinstallprompt', { cancelable: true });
        Object.defineProperty(e, 'prompt', { value: () => {
          window.__mwMockPromptCalls++;
          if (m === 'reject') return Promise.reject(new Error('browser blocked'));
          if (m === 'hang') return new Promise(() => {});
          return Promise.resolve();
        }});
        Object.defineProperty(e, 'userChoice', { value: m === 'accept' ? Promise.resolve({ outcome: 'accepted' }) : (m === 'reject' ? Promise.resolve({ outcome: 'dismissed' }) : (m === 'hang' ? new Promise(() => {}) : Promise.resolve({ outcome: 'dismissed' }))) });
        window.dispatchEvent(e);
      };
      const origAdd = window.addEventListener;
      let hooked = false;
      window.addEventListener = function(type, fn, opts) {
        const r = origAdd.call(this, type, fn, opts);
        if (type === 'beforeinstallprompt' && !hooked) {
          hooked = true;
          setTimeout(() => window.__mwFire(window.__mwMode), 0);
        }
        return r;
      };
    `;

    // b. 早到事件不丢 + 消费一次后不复用
    {
      const bctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await mockBackend(bctx);
      await bctx.addInitScript(makePromptInit('dismiss'));
      const bp = await bctx.newPage();
      await ready(bp, `${BASE}/mobile.html`);
      const btnText0 = await bp.locator('[data-testid="m-install-btn"]').innerText();
      await bp.locator('[data-testid="m-install-btn"]').click();
      await bp.waitForTimeout(700);
      const calls1 = await bp.evaluate(() => window.__mwMockPromptCalls);
      const inlineNote = await bp.locator('[data-testid="m-install-inline-note"]').innerText().catch(() => '');
      // 事件已消费，再点一次：mock 不应再被调用，且进入有反馈的引导分支
      await bp.locator('[data-testid="m-install-btn"]').click();
      await bp.waitForSelector('[data-testid="m-install-guide"]', { state: 'visible', timeout: 5000 });
      const calls2 = await bp.evaluate(() => window.__mwMockPromptCalls);
      record('5.安装', '早到 beforeinstallprompt（组件挂载前）被单例捕获并成功调用 prompt()',
        btnText0.trim() === '安装' && calls1 === 1 && inlineNote.includes('已取消'), { btnText0, calls1, inlineNote });
      record('5.安装', '事件消费一次后再次点击不重复调用同一 prompt，转入有反馈引导',
        calls2 === 1 && calls1 === 1, { calls1, calls2 });
      await bctx.close();
    }

    // c1. prompt reject 有反馈
    {
      const rctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await mockBackend(rctx);
      await rctx.addInitScript(makePromptInit('reject'));
      const rp = await rctx.newPage();
      await ready(rp, `${BASE}/mobile.html`);
      await rp.locator('[data-testid="m-install-btn"]').click();
      await rp.waitForSelector('[data-testid="m-install-guide"]', { state: 'visible', timeout: 5000 });
      await rp.waitForTimeout(400);
      const note = await rp.locator('[data-testid="m-guide-notice"]').innerText().catch(() => '');
      const mainBtnEnabled = await rp.locator('[data-testid="m-install-btn"]').isEnabled();
      record('5.安装', '系统安装 prompt() 抛错时有明确文案提示且按钮恢复可点', note.includes('拦截') && mainBtnEnabled, { note, mainBtnEnabled });
      await rctx.close();
    }

    // c2. prompt 4s 超时兜底（loading 先禁用，超时后恢复并给提示，绝不二次调 prompt）
    {
      const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      await mockBackend(tctx);
      await tctx.addInitScript(makePromptInit('hang'));
      const tp = await tctx.newPage();
      await ready(tp, `${BASE}/mobile.html`);
      await tp.locator('[data-testid="m-install-btn"]').click();
      await tp.waitForTimeout(150);
      const busyText = await tp.locator('[data-testid="m-install-btn"]').innerText();
      const busyDisabled = !(await tp.locator('[data-testid="m-install-btn"]').isEnabled());
      await tp.waitForSelector('[data-testid="m-install-guide"]', { state: 'visible', timeout: 8000 });
      await tp.waitForTimeout(300);
      const note = await tp.locator('[data-testid="m-guide-notice"]').innerText().catch(() => '');
      const callsAfterTimeout = await tp.evaluate(() => window.__mwMockPromptCalls);
      const enabledAfter = await tp.locator('[data-testid="m-install-btn"]').isEnabled();
      record('5.安装', '点击后进入 loading 防连点，4 秒未弹出系统框自动恢复并给提示且不重复调用',
        busyDisabled && busyText.includes('正在请求安装') && note.includes('未弹出') && callsAfterTimeout === 1 && enabledAfter,
        { busyText, busyDisabled, note, callsAfterTimeout, enabledAfter });
      await tctx.close();
    }

    // 华为浏览器 UA 分流验证当前浏览器卡片置顶
    {
      const hctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 13; HUAWEI Mate 60) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/99.0.0.0 HuaweiBrowser/14.0.0 Mobile Safari/537.36' });
      await mockBackend(hctx);
      const hp = await hctx.newPage();
      await ready(hp, `${BASE}/mobile.html`);
      await hp.locator('.bottom-nav [data-hub="me"]').click();
      await hp.waitForTimeout(500);
      await hp.locator('[data-testid="m-entry-guide-btn"]').click();
      await hp.waitForSelector('[data-testid="m-install-guide"]', { state: 'visible', timeout: 5000 });
      const firstKind = await hp.locator('.m-guide-card').first().getAttribute('data-guide-kind');
      record('5.安装', '华为浏览器 UA 打开指南时华为/荣耀卡片置顶为当前浏览器', firstKind === 'huawei', { firstKind });
      await hctx.close();
    }
  }

  // ---------------- 门禁 6：热铁盒与依赖洁净 ----------------
  console.log('\n===== [6] 热铁盒零触碰与仓库洁净 =====');
  {
    const baseSha = git(['merge-base', 'main', 'HEAD']).out || git(['rev-parse', 'origin/main']).out;
    const lsRth = git(['ls-files']).out.split('\n').filter(Boolean).filter(p => /rth|retinbox/i.test(p) && !/\.md$/.test(p));
    const strictTargets = Array.from(new Set([...lsRth, 'server-rth', '.github/workflows/deploy-server.yml']));
    const diffRth = git(['diff', '--name-only', baseSha, '--', ...strictTargets]).out;
    record('6.边界', '热铁盒/服务端部署与测试资产 diff 为空', diffRth === '', { checkedCount: strictTargets.length, diff: diffRth });

    // 文档中的热铁盒版本口径：README 入口行与群置顶文案必须彼此一致
    // （此前此门禁锁死「V4.4 冻结」，线上已同步至 v4.6 后该前提失效，改为校验两边口径统一）
    const readmeNow = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    const rthRow = readmeNow.split('\n').find(l => l.includes('math-developer.rth1.xyz')) || '';
    const promoNow = fs.readFileSync(path.join(ROOT, 'PROMO.md'), 'utf8');
    const grab = (t) => { const a = t.indexOf('③ 热铁盒网页'); const b = t.indexOf('三科覆盖', a); return a >= 0 && b > a ? t.slice(a, b) : null; };
    const promoBlock = grab(promoNow);
    record('6.边界', 'README 热铁盒入口行按当前口径注明 build:rth / deploy:rth，且群置顶文案与 README 版本口径一致',
      rthRow.includes('v4.6') && rthRow.includes('build:rth') && rthRow.includes('deploy:rth') && promoBlock !== null && promoBlock.includes('v4.6') && !promoBlock.includes('V4.4'),
      { rthRow, promoBlock });

    const pkgBase = JSON.parse(git(['show', `${baseSha}:package.json`]).out);
    const pkgNow = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const depsSame = JSON.stringify(pkgBase.dependencies) === JSON.stringify(pkgNow.dependencies) && JSON.stringify(pkgBase.devDependencies) === JSON.stringify(pkgNow.devDependencies);
    const lockDiff = git(['diff', '--name-only', baseSha, '--', 'package-lock.json', 'pnpm-lock.yaml']).out;
    record('6.边界', 'dependencies/devDependencies 与 lockfile 零改动', depsSame && lockDiff === '', { depsSame, lockDiff });

    const st = git(['status', '--porcelain']).out;
    record('6.边界', 'Git 工作区洁净（所有业务改动均已 commit，无未跟踪散落文件）', st === '', st);
    record('6.边界', '测试过程无任何未拦截的 /auth 或 /api 请求落到静态服务器', leakedAuthRequests === 0, { leakedAuthRequests });
  }
} catch (e) {
  record('EXCEPTION', '门禁脚本异常终止', false, String(e?.stack || e));
} finally {
  await browser.close();
  srv.close();
}

const passCount = results.filter(r => r.ok).length;
const failList = results.filter(r => !r.ok);
const summary = { timestamp: new Date().toISOString(), pass: failList.length === 0, total: results.length, passed: passCount, failed: failList.length, base: BASE, results };
fs.writeFileSync(path.join(REPORT_DIR, 'CHECK.json'), JSON.stringify(summary, null, 2));

const md = [
  '# v4.5 门禁检查报告（check-v45-gates.mjs）', '',
  `- 时间：${summary.timestamp}`,
  `- 部署模拟路径：${BASE}（GitHub Pages 子路径模拟）`,
  `- 结果：**${passCount}/${results.length} 通过**（失败 ${failList.length}）`, '',
  '| 分组 | 检查项 | 结果 | 摘要 |', '|---|---|---|---|',
  ...results.map(r => `| ${r.group} | ${r.name.replace(/\|/g, '\\|')} | ${r.ok ? 'PASS' : '**FAIL**'} | ${String(typeof r.detail === 'string' ? r.detail : JSON.stringify(r.detail)).replace(/\|/g, '\\|').slice(0, 140)} |`),
  '',
  '## 失败项详情（若有）', '',
  ...(failList.length ? failList.map(f => `### ${f.name}\n\`\`\`\n${JSON.stringify(f.detail)}\n${f.evidence}\n\`\`\``) : ['（无）']),
].join('\n');
fs.writeFileSync(path.join(REPORT_DIR, 'CHECK.md'), md);
console.log(`\n========== v4.5 门禁：${passCount}/${results.length} 通过（${failList.length ? '存在失败' : '全部通过'}） ==========`);
process.exit(failList.length === 0 ? 0 : 1);
