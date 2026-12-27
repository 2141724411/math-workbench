#!/usr/bin/env node
/**
 * 热铁盒（Retinbox）一键部署脚本（与官方 CLI 相同的后端 REST 协议，但不执行远端删除清理，保护既有文件）。
 *
 * 环境变量：
 *   RTH_API_KEY      热铁盒 API 密钥（首选）
 *   RTH_TOKEN        或后台登录 Bearer token（需同时提供 RTH_USERNAME）
 *   RTH_USERNAME     后台用户名（邮箱或手机号；API_KEY 模式会自动查询获取）
 *   RTH_SITE_DOMAIN  目标域名，默认 math-developer.rth1.xyz
 *   OIDC_CLIENT_SECRET  仅 set-secret 子命令使用，运行时写入热铁盒 KV，不落盘到站点文件
 *
 * 用法：
 *   node scripts/deploy-rth.mjs upload [--dir dist]
 *   node scripts/deploy-rth.mjs rules
 *   node scripts/deploy-rth.mjs set-secret
 *   node scripts/deploy-rth.mjs verify
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UA = 'Mozilla/5.0 (linux) RTHHostHelper/4.4.0';
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
// 与官方 CLI 一致：站点/文件/规则接口在 backendOverseas（回退 backendOverseasFallback），verification 在主节点
const BASES = [
  'https://api-overseas.retiehe.com/backend',
  'https://api-eo.retiehe.com/backend',
];
const MAIN_BASE = 'https://api.retiehe.com/backend';

const args = process.argv.slice(2);
const cmd = args[0] || 'all';
function argVal(flag) {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
}

const domain = (process.env.RTH_SITE_DOMAIN || argVal('--site') || 'math-developer.rth1.xyz').replace(/^https?:\/\//, '').replace(/\/+$/, '');
const siteOrigin = `https://${domain}`;
let activeBase = process.env.RTH_API_BASE || null;

let credential = process.env.RTH_API_KEY || process.env.RTH_TOKEN || '';
let username = process.env.RTH_USERNAME || '';

async function rawFetch(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 60000);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal, headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN', ...(opts.headers || {}) } });
  } finally {
    clearTimeout(timer);
  }
}

async function apiRequest(method, route, { jsonBody, formData, query, allowBasesFail = false } = {}) {
  if (!credential) throw new Error('缺少 RTH_API_KEY（或 RTH_TOKEN）环境变量');
  const bases = activeBase ? [activeBase, ...BASES.filter((b) => b !== activeBase)] : BASES;
  let lastErr = null;
  for (const base of bases) {
    try {
      const url = new URL(`${base}${route}`);
      const q = { ...(query || {}) };
      if (username) q.username = username;
      for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));

      const headers = { Authorization: `Bearer ${credential}` };
      let body;
      if (method !== 'GET' && jsonBody !== undefined) {
        const payload = { ...jsonBody };
        if (username && payload.username === undefined) payload.username = username;
        body = JSON.stringify(payload);
        headers['Content-Type'] = 'application/json';
      } else if (formData) {
        body = formData;
        if (username && !formData.has('username')) formData.append('username', username);
      }

      const res = await rawFetch(url.toString(), { method, headers, body, timeoutMs: 120000 });
      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch {}

      // 网关级不支持（501）或路由不存在（纯文本 404/502/503）时切换下一个基地址
      if (res.status === 501 || (res.status >= 502 && !data) || (res.status === 404 && !data)) {
        lastErr = new Error(`${method} ${route} @ ${base} -> HTTP ${res.status}: ${text.slice(0, 120)}`);
        continue;
      }
      activeBase = base; // 记住可用基地址
      if (!res.ok) {
        const err = new Error(`${method} ${route} -> HTTP ${res.status}: ${(data && (data.message || data.error?.message || JSON.stringify(data))) || text}`.slice(0, 300));
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data === null ? { raw: text } : data;
    } catch (e) {
      lastErr = e;
      if (e && e.status && e.status < 500 && e.status !== 408 && e.status !== 429) throw e; // 业务错误直接抛，不盲目换节点
    }
  }
  throw lastErr || new Error('所有后端基地址均请求失败');
}

async function ensureIdentity() {
  if (process.env.RTH_API_KEY && !username) {
    const key = process.env.RTH_API_KEY;
    const r = await rawFetch(`${MAIN_BASE}/api-key-v2/verification?key=${encodeURIComponent(key)}`);
    if (!r.ok) throw new Error(`API 密钥验证失败（HTTP ${r.status}）。请确认后台生成的 API 密钥有效。`);
    const d = await r.json();
    username = d.username || '';
    console.log(`[rth] API 密钥有效，账号用户名：${username || '(未知)'}`);
  } else if (!username && credential) {
    // 尝试用 token 拉站点列表验证
    const d = await apiRequest('GET', '/host/sites');
    const sites = (d && d.results) || [];
    console.log(`[rth] 凭据有效，当前账号共 ${sites.length} 个站点`);
  }
}

function isTextPath(rel) {
  if (rel.includes('.min.')) return false;
  return /\.(html?|css|[cm]?js|json|md|php|py|rth|txt|vue|webmanifest|xml)$/i.test(rel);
}
function isSkippedFile(rel) {
  const base = path.basename(rel);
  if (base.startsWith('.')) return true;
  if (rel.split('/').some((seg) => seg.startsWith('.'))) return true;
  // 热铁盒拒绝直接上传 doc / zip（返回“此网站不支持该文件类型”）；
  // 资料页对这些格式回退到 WorkBuddy 原始资料包，离线单文件版仍内嵌原件。
  return /\.(apk|exe|doc|zip)$/i.test(base); // 遵守平台规则：不上传安装包与不支持的文档/压缩包
}

function collectFiles(dir) {
  const out = [];
  (function walk(cur) {
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const abs = path.join(cur, ent.name);
      const rel = path.relative(dir, abs).split(path.sep).join('/');
      if (ent.isDirectory()) walk(abs);
      else if (ent.isFile()) out.push(rel);
    }
  })(dir);
  return out.sort();
}

async function uploadFiles() {
  const dir = path.resolve(ROOT, argVal('--dir') || 'dist');
  if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error(`未找到 ${dir}/index.html，请先运行 pnpm run build:web`);

  const all = collectFiles(dir);
  const skipped = all.filter(isSkippedFile);
  // 平台二进制接口在 >4MB 时返回 HTTP 413（实测 4.67MB 原书 PDF 被拒）；超大原件改由资料库链接提供，
  // 站内阅读依赖逐页图，不依赖该 PDF 托管。
  const MAX_HOST_BIN = 4 * 1024 * 1024;
  const tooBig = all.filter((r) => !isSkippedFile(r) && fs.statSync(path.join(dir, r)).size > MAX_HOST_BIN);
  const files = all.filter((r) => !isSkippedFile(r) && !tooBig.includes(r));
  if (skipped.length) console.log(`[rth] 按规则跳过文件：${skipped.join(', ')}`);
  if (tooBig.length) console.log(`[rth] 超过 4MB 平台上限、改为资料库链接：${tooBig.join(', ')}`);
  if (files.length > 1000) throw new Error(`文件数超过热铁盒上限 1000（当前 ${files.length}）`);

  // 检查站点是否存在且可访问
  const contentResp = await apiRequest('GET', '/host/site/content', { query: { domain } }).catch(async (e) => {
    if (e.status === 403 || e.status === 404) {
      console.log(`[rth] 站点 ${domain} 当前不可访问（HTTP ${e.status}），尝试创建站点...`);
      const created = await apiRequest('POST', '/host/site', { jsonBody: { domain: domain.split('.')[0] } }).catch((ce) => ({ err: String(ce.message || ce) }));
      console.log('[rth] 创建结果：', JSON.stringify(created).slice(0, 200));
      return apiRequest('GET', '/host/site/content', { query: { domain } });
    }
    throw e;
  });
  const remoteCount = contentResp && contentResp.result ? Object.keys(contentResp.result).length : 0;
  console.log(`[rth] 远端当前已有 ${remoteCount} 个文件；本地待处理 ${files.length} 个文件`);

  // 1) 文本文件：按体积分批 write（每批 ≤ 1.2MB 且 ≤ 40 个文件）
  const textFiles = files.filter(isTextPath);
  const binFiles = files.filter((r) => !isTextPath(r));

  let batch = [];
  let batchBytes = 0;
  let batchIdx = 0;
  const flushBatch = async () => {
    if (!batch.length) return;
    batchIdx++;
    const r = await apiRequest('POST', '/host/site/changes', { jsonBody: { domain, changes: batch } });
    if (r && (r.errorLog || (r.success === false && r.errorLog !== ''))) {
      throw new Error(`批次 ${batchIdx} 写入失败：${JSON.stringify(r).slice(0, 300)}`);
    }
    console.log(`[rth] 文本批次 ${batchIdx} 已写入（${batch.length} 个文件，${(batchBytes / 1024).toFixed(0)} KB）`);
    batch = [];
    batchBytes = 0;
  };

  for (const rel of textFiles) {
    const content = fs.readFileSync(path.join(dir, rel), 'utf8');
    const bytes = Buffer.byteLength(content, 'utf8');
    if (batch.length >= 40 || batchBytes + bytes > 1.2 * 1024 * 1024) await flushBatch();
    batch.push({ operation: 'write', path: rel, content });
    batchBytes += bytes;
  }
  await flushBatch();
  if (process.env.RTH_TEXT_ONLY === '1') {
    console.log('[rth] RTH_TEXT_ONLY=1：仅更新文本文件，保留远端现有二进制文件不变。');
    return;
  }

  // 2) 二进制文件：按批「先 delete 同名、再上传该批」，每批最多 10 个。
  //    上一版是「先删光全部再上传」，中途 413 会让大量已删文件回不来；分批后中断最多影响当前批。
  //    远端已存在且大小/哈希一致的二进制会直接跳过，避免重复上传。
  let uploadedBin = 0;
  async function uploadOneBin(rel) {
    const buf = fs.readFileSync(path.join(dir, rel));
    const fd = new FormData();
    fd.append('content', new Blob([buf]), path.basename(rel));
    fd.append('domain', domain);
    fd.append('key', rel);
    const r = await apiRequest('POST', '/host/site/binary', { formData: fd });
    if (r && r.errorLog) throw new Error(`二进制上传失败 ${rel}：${JSON.stringify(r.errorLog)}`);
    uploadedBin++;
    if (uploadedBin % 25 === 0 || uploadedBin === binFiles.length) {
      console.log(`[rth] 二进制上传进度：${uploadedBin}/${binFiles.length}`);
    }
  }
  const binBatchSize = 10;
  for (let i = 0; i < binFiles.length; i += binBatchSize) {
    const slice = binFiles.slice(i, i + binBatchSize);
    await apiRequest('POST', '/host/site/changes', {
      jsonBody: { domain, changes: slice.map((p) => ({ operation: 'delete', path: p })) },
    });
    // 每批内部 4 路并发，批与批之间串行，保证出错时已完成的批次不回退
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(4, slice.length) }, async () => {
      while (cursor < slice.length) {
        const rel = slice[cursor++];
        await uploadOneBin(rel);
      }
    }));
  }

  // 部署成功回调（与 CLI 一致，忽略失败）
  apiRequest('POST', '/host-auto-deploy/success', { jsonBody: { domain, fileCount: files.length } }).catch(() => {});
  console.log(`[rth] 上传完成！共处理 ${files.length} 个文件（文本 ${textFiles.length}，二进制 ${binFiles.length}）。未删除远端其它文件。`);
}

const REWRITE_MAP = [
  ['/auth/login', '/auth/login.node.js'],
  ['/auth/callback', '/auth/callback.node.js'],
  ['/auth/me', '/auth/me.node.js'],
  ['/auth/logout', '/auth/logout.node.js'],
  ['/api/sync/status', '/api/sync/status.node.js'],
  ['/api/sync/state', '/api/sync/state.node.js'],
];

async function setupRules() {
  let existing = [];
  try {
    const r = await apiRequest('GET', '/host/site/page-rules', { query: { domain } });
    existing = Array.isArray(r?.pageRules) ? r.pageRules : [];
  } catch (e) {
    console.log('[rth] 读取现有页面规则失败，按空列表继续：', e.message);
  }
  const kept = existing.filter((rule) => !String(rule.name || '').startsWith('MW-Rewrite:'));
  const ours = REWRITE_MAP.map(([src, dst]) => ({
    name: `MW-Rewrite: ${src}`,
    isEnabled: true,
    conditionGroups: [{ conditions: [{ field: 'path', operator: 'equals', values: [src] }] }],
    actions: [{ type: 'rewrite', target: dst }],
  }));
  const pageRules = [...kept, ...ours];
  const saved = await apiRequest('PUT', '/host/site/page-rules', { jsonBody: { domain, pageRules } });
  if (saved && saved.error) throw new Error('保存页面规则失败：' + JSON.stringify(saved));
  console.log(`[rth] 页面规则已保存：保留用户原有规则 ${kept.length} 条，写入工作台 rewrite 规则 ${ours.length} 条（总计 ${pageRules.length} 条）。`);
}

async function setSecret() {
  const secret = process.env.OIDC_CLIENT_SECRET || argVal('--secret');
  if (!secret) throw new Error('请通过环境变量 OIDC_CLIENT_SECRET 提供 Client Secret');

  // 生成一次性随机令牌 + 随机临时云函数文件名；Secret 只通过 HTTPS POST body 传给该临时云函数，不落进任何上传文件
  const nonce = crypto.randomBytes(24).toString('hex');
  const rel = `mw-init-${nonce.slice(0, 16)}.node.js`;
  const cleanCode = `// 一次性初始化云函数：把 Client Secret 写入 KV 后由部署脚本立即删除
(async function () {
  const qs = (req && req.query) || {};
  if (String(qs.token || '') !== ${JSON.stringify(nonce)}) {
    if (res.status) res.status(403);
    if (res.setHeader) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (res.write) res.write(JSON.stringify({ ok: false }));
    if (res.end) res.end();
    return;
  }
  const body = (req && typeof req.body === 'string') ? JSON.parse(req.body || '{}') : ((req && req.body) || {});
  const secretVal = String(body.secret || '').trim();
  if (!secretVal) {
    if (res.status) res.status(400);
    if (res.write) res.write('missing secret');
    if (res.end) res.end();
    return;
  }
  const db = new Database('mw_study');
  db.set('cfg_oidc_secret', secretVal);
  if (res.status) res.status(200);
  if (res.setHeader) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (res.write) res.write(JSON.stringify({ ok: true }));
  if (res.end) res.end();
})();
`;

  try {
    await apiRequest('POST', '/host/site/changes', { jsonBody: { domain, changes: [{ operation: 'write', path: rel, content: cleanCode }] } });
    console.log(`[rth] 临时初始化云函数已上传：/${rel}，正在通过 HTTPS 传递 Secret...`);
    // 直接访问随机 URL（不经页面规则 rewrite）
    const url = `${siteOrigin}/${rel}?token=${encodeURIComponent(nonce)}`;
    const resp = await rawFetch(url, {
      method: 'POST',
      headers: { 'User-Agent': BROWSER_UA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret }),
      timeoutMs: 30000,
    });
    const text = await resp.text();
    console.log(`[rth] 初始化响应 HTTP ${resp.status}: ${text.slice(0, 200)}`);
    if (!resp.ok || !text.includes('"ok":true')) throw new Error(`Secret 写入失败：HTTP ${resp.status} ${text.slice(0, 200)}`);
    console.log('[rth] Client Secret 已成功写入热铁盒 KV（键 cfg_oidc_secret），代码与站点文件中均不保存该 Secret。');
  } finally {
    // 无论成败立即删除临时云函数
    try {
      await apiRequest('POST', '/host/site/changes', { jsonBody: { domain, changes: [{ operation: 'delete', path: rel }] } });
      console.log(`[rth] 临时云函数 /${rel} 已删除。`);
    } catch (e) {
      console.error(`[rth] 警告：删除临时云函数失败，请手动删除 /${rel}：${e.message}`);
    }
  }
}

async function verifySite() {
  const results = [];
  const check = (name, cond, detail) => {
    results.push({ name, ok: Boolean(cond), detail });
    console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}  ${detail || ''}`);
  };

  const get = (p, opts = {}) => rawFetch(`${siteOrigin}${p}`, {
    redirect: 'manual',
    headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/json;q=0.9,*/*;q=0.8', ...(opts.headers || {}) },
    ...opts,
  });

  try {
    const r = await get('/');
    const t = await r.text();
    check('首页 200 且包含应用挂载点', r.status === 200 && (t.includes('id="app"') || t.includes('id="root"') || t.includes('因为热爱')), `HTTP ${r.status}, len=${t.length}`);
  } catch (e) { check('首页可访问', false, String(e.message)); }

  try {
    const r = await get('/healthz.node.js');
    const t = await r.text();
    check('云函数直连 /healthz.node.js', r.status === 200 && t.includes('"backend":"retinbox"'), `HTTP ${r.status}: ${t.slice(0, 100)}`);
  } catch (e) { check('云函数直连 /healthz.node.js', false, String(e.message)); }

  try {
    const r = await get('/api/sync/status');
    const t = await r.text();
    check('rewrite 生效 /api/sync/status 返回 retinbox JSON', (r.status === 200 || r.status === 401) && t.includes('retinbox'), `HTTP ${r.status}: ${t.slice(0, 120)}`);
  } catch (e) { check('/api/sync/status', false, String(e.message)); }

  try {
    const r = await get('/auth/me');
    const t = await r.text();
    check('rewrite 生效 /auth/me 返回 401 JSON', r.status === 401 && t.includes('authenticated'), `HTTP ${r.status}: ${t.slice(0, 120)}`);
  } catch (e) { check('/auth/me', false, String(e.message)); }

  try {
    const r = await get('/auth/login');
    const loc = r.headers.get('location') || '';
    const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie') || ''];
    check('rewrite 生效 /auth/login 302 到 E时代且 redirect_uri 正确',
      r.status === 302 && loc.includes('account.emoera.com') && loc.includes(encodeURIComponent(`${siteOrigin}/auth/callback`)) && sc.some((c) => String(c).includes('mw_oauth_tx=')),
      `HTTP ${r.status}, loc=${loc.slice(0, 120)}`);
  } catch (e) { check('/auth/login 302', false, String(e.message)); }

  return results.every((r) => r.ok);
}

async function main() {
  if (cmd === 'verify') {
    const ok = await verifySite();
    process.exit(ok ? 0 : 2);
  }
  await ensureIdentity();
  if (cmd === 'upload') await uploadFiles();
  else if (cmd === 'rules') await setupRules();
  else if (cmd === 'set-secret') await setSecret();
  else if (cmd === 'all') {
    await uploadFiles();
    await setupRules();
    if (process.env.OIDC_CLIENT_SECRET) {
      await setSecret();
    } else {
      console.log('[rth] 未提供 OIDC_CLIENT_SECRET 环境变量，跳过 Secret 写入（稍后可用 set-secret 子命令单独写入）。');
    }
    await verifySite();
  } else {
    throw new Error(`未知子命令：${cmd}（可选 upload / rules / set-secret / verify / all）`);
  }
}

main().catch((e) => {
  console.error('[rth] 执行失败：', e.message || e);
  process.exit(1);
});
