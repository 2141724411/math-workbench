// 小白一键自检页 /check.html 本地闭环 E2E（测试 dist-rth 中真实生成的 check.html 与 callback.html 桥接页）
import { chromium } from 'playwright-core';
import http from 'node:http';
import crypto from 'node:crypto';
import querystring from 'node:querystring';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCore } from '../server-rth/core.cjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_RTH = path.join(ROOT, 'dist-rth');
const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
const CLIENT_ID = 'auto-1su2acchc3zg';
const CLIENT_SECRET = 'checkpage-secret-' + crypto.randomBytes(8).toString('hex');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'cp-kid', alg: 'RS256', use: 'sig' };
const codes = new Map();
const tokens = new Map();
function signJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'cp-kid' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`;
}
async function idpFetch(url, opts = {}) {
  if (url.includes('/.well-known/openid-configuration')) throw new Error('offline');
  if (url.includes('/oidc/jwks')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
  if (url.includes('/oidc/token')) {
    const body = querystring.parse(String(opts.body || ''));
    const rec = codes.get(body.code);
    if (!rec || body.client_secret !== CLIENT_SECRET) return { ok: false, status: 401, text: async () => JSON.stringify({ message: 'invalid_client' }) };
    codes.delete(body.code);
    const calc = crypto.createHash('sha256').update(String(body.code_verifier || '')).digest('base64url');
    if (calc !== rec.challenge) return { ok: false, status: 400, text: async () => JSON.stringify({ message: 'pkce_fail' }) };
    const now = Math.floor(Date.now() / 1000);
    const at = 'at_' + crypto.randomBytes(6).toString('hex');
    tokens.set(at, { sub: 'checkpage-user', name: '自检页测试用户' });
    return { ok: true, status: 200, text: async () => JSON.stringify({ data: { accessToken: at, idToken: signJwt({ iss: 'https://accountapi.emoera.com/api', sub: 'checkpage-user', aud: CLIENT_ID, exp: now + 3600, iat: now, nonce: rec.nonce }) } }) };
  }
  if (url.includes('/oidc/userinfo')) {
    const u = tokens.get(String(opts.headers?.Authorization || '').replace(/^Bearer\s+/, ''));
    return u ? { ok: true, status: 200, json: async () => u } : { ok: false, status: 401, json: async () => ({}) };
  }
  throw new Error('unexpected fetch');
}
const kvStores = new Map();
class MemDB {
  constructor(n) { if (!kvStores.has(n)) kvStores.set(n, new Map()); this.s = kvStores.get(n); }
  async get(k) { return this.s.has(k) ? this.s.get(k) : null; }
  set(k, v) { this.s.set(k, String(v)); }
  delete(k) { this.s.delete(k); }
  async listKeys() { return [...this.s.keys()]; }
}

let core = null;
let serverOrigin = '';
const fnRoutes = {
  '/auth/login.node.js': 'login',
  '/auth/callback.node.js': 'callback',
  '/auth/me.node.js': 'me',
  '/auth/logout.node.js': 'logout',
  '/api/sync/status.node.js': 'syncStatus',
  '/api/sync/state.node.js': 'syncState',
  '/healthz.node.js': 'health',
};
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (u.pathname === '/fake-idp/authorize') {
      const code = 'code_' + crypto.randomBytes(8).toString('hex');
      codes.set(code, { challenge: u.searchParams.get('code_challenge'), nonce: u.searchParams.get('nonce') });
      const rd = u.searchParams.get('redirect_uri') || `${serverOrigin}/auth/callback`;
      const target = `${rd}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(u.searchParams.get('state') || '')}`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><body><script>location.replace(${JSON.stringify(target)});</script></body></html>`);
      return;
    }
    if (core && fnRoutes[u.pathname]) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString('utf8');
      const query = {};
      u.searchParams.forEach((v, k) => { query[k] = v; });
      const spec = await core[fnRoutes[u.pathname]]({ method: req.method, query, headers: req.headers, cookies: {}, bodyText: raw });
      const headers = { ...(spec.headers || {}) };
      if (spec.cookies?.length) headers['Set-Cookie'] = spec.cookies;
      res.writeHead(spec.status || 200, headers);
      res.end(spec.body || '');
      return;
    }
    const p = u.pathname === '/auth/callback' ? path.join(DIST_RTH, 'auth/callback.html')
      : path.join(DIST_RTH, u.pathname === '/' ? 'index.html' : u.pathname);
    if (!p.startsWith(DIST_RTH) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
serverOrigin = `http://127.0.0.1:${server.address().port}`;

core = createCore({
  config: {
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    redirectUri: `${serverOrigin}/auth/callback`,
    appOrigin: serverOrigin,
    secureCookies: false,
    discoveryUrl: 'http://127.0.0.1:1/unreachable',
    fallbackEndpoints: {
      authorization_endpoint: `${serverOrigin}/fake-idp/authorize`,
      token_endpoint: 'https://accountapi.emoera.com/api/oidc/token',
      userinfo_endpoint: 'https://accountapi.emoera.com/api/oidc/userinfo',
      jwks_uri: 'https://accountapi.emoera.com/api/oidc/jwks',
      issuer: 'https://accountapi.emoera.com/api',
    },
  },
  fetchImpl: idpFetch,
  getRawDb: (n) => new MemDB(n),
});

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`[PASS] ${name}`); }
  else { fail++; console.log(`[FAIL] ${name}`, typeof detail === 'string' ? detail.slice(0, 400) : JSON.stringify(detail).slice(0, 400)); }
}

const browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  // 场景 A：未登录进入自检页 → 点一次大按钮 → 自动登录回跳 → 自动备份与读回全绿
  await page.goto(serverOrigin + '/check.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('a.big-btn', { timeout: 10000 });
  const okCountBefore = await page.locator('li.item.ok').count();
  check('A 未登录打开自检页自动完成基础检查并显示一键按钮', okCountBefore >= 2 && (await page.locator('a.big-btn').innerText()).includes('一键登录'));

  await Promise.all([
    page.waitForURL((u) => u.pathname === '/check.html' && u.search === '', { timeout: 20000 }),
    page.locator('a.big-btn').click(),
  ]);
  await page.waitForFunction(() => document.body.innerText.includes('全部检查通过') || document.body.innerText.includes('没通过') || document.body.innerText.includes('未通过'), null, { timeout: 20000 });
  const txtA = await page.locator('body').innerText();
  check('A 一键登录后自动回到 /check.html 并完成云端备份全绿', txtA.includes('全部检查通过') && txtA.includes('自检页测试用户') && txtA.includes('云端备份写入成功') && txtA.includes('读回数据 100% 一致'), txtA);
  await page.screenshot({ path: process.env.CHECK_SHOT_PATH || '/tmp/check-page-green.png', fullPage: true });

  // 场景 B：已有用户数据时自检只读不覆盖
  const pre = await page.evaluate(async () => {
    const me = await (await fetch('/auth/me.node.js')).json();
    const body = { format: 'mw-backup-envelope', envelopeVersion: 1, appVersion: '4.2.0', exportedAt: new Date().toISOString(), data: { realStudy: '真实学习记录勿动', n: 42 } };
    const r = await fetch('/api/sync/state.node.js', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': me.csrfToken }, body: JSON.stringify(body) });
    return await r.json();
  });
  check('B 预置一条真实用户云端备份成功', pre && pre.revision >= 2, pre);

  await page.goto(serverOrigin + '/check.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.innerText.includes('全部检查通过') || document.body.innerText.includes('没通过'), null, { timeout: 20000 });
  const txtB = await page.locator('body').innerText();
  const afterRead = await page.evaluate(async () => await (await fetch('/api/sync/state.node.js')).json());
  check('B 已有云端数据时自检走只读分支且不覆盖用户数据', txtB.includes('自检没有改动或覆盖它') && afterRead.data && afterRead.data.realStudy === '真实学习记录勿动' && afterRead.revision === pre.revision, { txt: txtB.slice(-300), after: afterRead });
  check('全流程 pageerror = 0', errors.length === 0, errors.join(';'));
} catch (e) {
  check('自检页 E2E 执行未抛异常', false, String(e.message) + ' url=' + page.url());
} finally {
  await browser.close();
  server.close();
}

console.log(`\nCheck-page E2E: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
