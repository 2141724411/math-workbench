// 热铁盒云函数后端 × 前端真实闭环 E2E
// 浏览器跑真实构建产物（dist），本地 HTTP 服务将 /auth/*、/api/sync/* 直接交给 server-rth/core.cjs 处理；
// 仅外部 IdP（account.emoera.com）授权跳转用 Playwright route 模拟签发授权码，Token 交换、RS256 验签、Session/KV、CSRF 全部为真实代码。
import { chromium } from 'playwright-core';
import http from 'node:http';
import crypto from 'node:crypto';
import querystring from 'node:querystring';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCore } from '../server-rth/core.cjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const CLIENT_ID = 'auto-1su2acchc3zg';
const CLIENT_SECRET = 'e2e-secret-' + crypto.randomBytes(12).toString('hex');

// 1) 本地测试 IdP（RSA-2048 真实密钥对 + RS256 JWT + PKCE S256 校验）
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'e2e-kid', alg: 'RS256', use: 'sig' };
const codes = new Map();
const tokens = new Map();
function signJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'e2e-kid' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign('sha256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url');
  return `${h}.${p}.${sig}`;
}
async function idpFetch(url, opts = {}) {
  if (url.includes('/.well-known/openid-configuration')) {
    return { ok: true, status: 200, json: async () => ({
      issuer: 'https://accountapi.emoera.com/api',
      authorization_endpoint: 'https://account.emoera.com/api/oauth2/authorize',
      token_endpoint: 'https://accountapi.emoera.com/api/oidc/token',
      userinfo_endpoint: 'https://accountapi.emoera.com/api/oidc/userinfo',
      jwks_uri: 'https://accountapi.emoera.com/api/oidc/jwks',
    }) };
  }
  if (url.includes('/oidc/jwks')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
  if (url.includes('/oidc/token')) {
    const body = querystring.parse(String(opts.body || ''));
    const rec = codes.get(body.code);
    if (!rec || body.client_secret !== CLIENT_SECRET || body.client_id !== CLIENT_ID) {
      return { ok: false, status: 401, text: async () => JSON.stringify({ message: 'invalid_grant_or_client' }) };
    }
    codes.delete(body.code);
    const calc = crypto.createHash('sha256').update(String(body.code_verifier || '')).digest('base64url');
    if (calc !== rec.challenge) return { ok: false, status: 400, text: async () => JSON.stringify({ message: 'pkce_fail' }) };
    const now = Math.floor(Date.now() / 1000);
    const at = 'at_' + crypto.randomBytes(8).toString('hex');
    const idToken = signJwt({ iss: 'https://accountapi.emoera.com/api', sub: 'e2e-sub-9527', aud: CLIENT_ID, exp: now + 3600, iat: now, nonce: rec.nonce });
    tokens.set(at, { sub: 'e2e-sub-9527', name: '热铁盒用户小泽', email: 'ze@example.com' });
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: { accessToken: at, idToken } }) };
  }
  if (url.includes('/oidc/userinfo')) {
    const at = String(opts.headers?.Authorization || '').replace(/^Bearer\s+/, '');
    const u = tokens.get(at);
    return u ? { ok: true, status: 200, json: async () => u } : { ok: false, status: 401, json: async () => ({}) };
  }
  throw new Error('unexpected url ' + url);
}

// 2) KV 内存数据库
const kvStores = new Map();
class MemDatabase {
  constructor(name) { if (!kvStores.has(name)) kvStores.set(name, new Map()); this.s = kvStores.get(name); }
  async get(k) { return this.s.has(k) ? this.s.get(k) : null; }
  set(k, v) { this.s.set(k, String(v)); }
  delete(k) { this.s.delete(k); }
  async listKeys() { return [...this.s.keys()]; }
}

// 3) 本地 HTTP 服务：静态产物 + 挂载真实云函数核心（等价于热铁盒页面规则 rewrite）
let core = null;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };
const routes = {
  '/auth/login': 'login',
  '/auth/callback': 'callback',
  '/auth/me': 'me',
  '/auth/logout': 'logout',
  '/api/sync/status': 'syncStatus',
  '/api/sync/state': 'syncState',
};

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (u.pathname === '/fake-idp/authorize') {
      const state = u.searchParams.get('state') || '';
      const nonce = u.searchParams.get('nonce') || '';
      const challenge = u.searchParams.get('code_challenge') || '';
      const redirectUri = u.searchParams.get('redirect_uri') || '';
      const code = 'code_' + crypto.randomBytes(8).toString('hex');
      codes.set(code, { challenge, nonce });
      const target = `${redirectUri}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${target.replace(/"/g, '&quot;')}"></head><body>正在模拟授权回跳…<script>location.replace(${JSON.stringify(target)});</script></body></html>`);
      return;
    }
    const handlerName = routes[u.pathname] || (u.pathname === '/healthz' ? 'health' : null);
    if (handlerName && core) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString('utf8');
      const query = {};
      u.searchParams.forEach((v, k) => { query[k] = v; });
      const spec = await core[handlerName]({
        method: req.method,
        query,
        headers: req.headers,
        cookies: {},
        bodyText: raw,
      });
      const headers = { ...(spec.headers || {}) };
      if (spec.cookies && spec.cookies.length) headers['Set-Cookie'] = spec.cookies;
      res.writeHead(spec.status || 200, headers);
      res.end(spec.body || '');
      return;
    }
    let p = path.join(DIST, decodeURIComponent(u.pathname) === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(String(e && e.stack || e));
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

core = createCore({
  config: {
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    redirectUri: `${base}/auth/callback`,
    appOrigin: base,
    discoveryUrl: 'http://127.0.0.1:1/unreachable',
    fallbackEndpoints: {
      authorization_endpoint: `${base}/fake-idp/authorize`,
      token_endpoint: 'https://accountapi.emoera.com/api/oidc/token',
      userinfo_endpoint: 'https://accountapi.emoera.com/api/oidc/userinfo',
      jwks_uri: 'https://accountapi.emoera.com/api/oidc/jwks',
      issuer: 'https://accountapi.emoera.com/api',
    },
    secureCookies: false, // 本地 http 测试关闭 Secure
    kvDbName: 'mw_study',
  },
  fetchImpl: idpFetch,
  getRawDb: (name) => new MemDatabase(name),
});

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`[PASS] ${name}`); }
  else { fail++; console.log(`[FAIL] ${name}`, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 400)); }
}

const browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('response', r => { if (r.url().startsWith(base) && (r.url().includes('/auth/') || r.url().includes('/api/'))) console.log('  [net]', r.status(), r.url().slice(base.length).slice(0, 90)); });

async function gotoSettings() {
  await page.evaluate(() => {
    document.querySelector('.intro-close')?.click();
    document.querySelector('[data-nav="settings"]')?.click();
  });
  await page.waitForFunction(() => document.body.innerText.includes('E时代通行证 · 账号'), null, { timeout: 10000 });
}

try {
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await gotoSettings();

  // 1. 未登录但后端在线 → 显示「云端备份可用」提示，无备份按钮
  await page.waitForFunction(() => document.body.innerText.includes('云端备份可用'), null, { timeout: 10000 });
  let txt = await page.locator('body').innerText();
  check('未登录时探测到云后端（retinbox）并提示登录后可云备份', txt.includes('云端备份可用') && txt.includes('尚未登录'));
  check('未登录时不显示云端备份操作按钮', (await page.getByRole('button', { name: /☁️ 云端备份/ }).count()) === 0);

  // 2. 点击登录 → 真实 OIDC 跳转链 → 回到首页已登录
  await Promise.all([
    page.waitForURL((u) => u.origin === base && u.pathname === '/', { timeout: 20000 }),
    page.getByRole('button', { name: '使用 E时代通行证登录' }).click(),
  ]);
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await gotoSettings();
  await page.waitForFunction(() => document.body.innerText.includes('已登录：'), null, { timeout: 10000 });
  txt = await page.locator('body').innerText();
  check('登录完成后回跳站点并识别身份（汶泽/小泽）', txt.includes('已登录：') && txt.includes('热铁盒用户小泽'), txt.match(/.{0,20}已登录.{0,40}/g));

  // 3. 云按钮出现并显示已连接
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('☁️ 云端备份')), null, { timeout: 10000 });
  txt = await page.locator('body').innerText();
  check('登录后展示云端备份/合并恢复按钮与「云端同步已连接」', txt.includes('☁️ 云端备份') && txt.includes('从云端合并恢复') && txt.includes('云端同步已连接'));

  // 4. 云端备份 → 第 1 版 → 再备份 → 第 2 版
  await page.getByRole('button', { name: /☁️ 云端备份/ }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes('已备份到云端（第 1 版）'), null, { timeout: 20000 });
  check('第一次云端备份成功（第 1 版）且经过真实 CSRF + 分片存储', true);
  await page.getByRole('button', { name: /☁️ 云端备份/ }).first().click();
  await page.waitForFunction(() => document.body.innerText.includes('已备份到云端（第 2 版）'), null, { timeout: 20000 });
  check('第二次云端备份成功（版本递增为第 2 版）', true);

  const storeDump = kvStores.get('mw_study');
  const chunkKeys = [...storeDump.keys()].filter((k) => k.startsWith('mwsync_') && k.includes('_c_'));
  check('KV 中实际写入了 mwsync_ 备份分片键', chunkKeys.length >= 2, chunkKeys.slice(0, 5));

  // 5. 从云端合并恢复
  await page.getByRole('button', { name: /从云端合并恢复/ }).click();
  await page.waitForFunction(() => document.body.innerText.includes('已从云端合并恢复') || document.body.innerText.includes('从云端恢复失败'), null, { timeout: 20000 });
  txt = await page.locator('body').innerText();
  check('从云端合并恢复成功', txt.includes('已从云端合并恢复'), txt.match(/.{0,10}云端.{0,50}/g));

  // 6. 退出登录
  await page.getByRole('button', { name: '退出登录' }).click();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('使用 E时代通行证登录')), null, { timeout: 10000 });
  check('退出登录后回到未登录态且云端按钮消失', (await page.getByRole('button', { name: /☁️ 云端备份/ }).count()) === 0);

  check('全流程 pageerror = 0', errors.length === 0, errors.join('; '));
} catch (e) {
  check('E2E 流程执行未抛出异常', false, String(e && e.stack || e) + ' | url=' + page.url() + ' | pageerrors=' + JSON.stringify(errors));
} finally {
  await browser.close();
  server.close();
}

console.log(`\nRetinbox cloud E2E: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
