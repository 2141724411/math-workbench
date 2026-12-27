// 热铁盒真实路由架构 E2E：前端 .node.js 直连 + 无后缀 /auth/callback 静态桥接页
// 验证：VITE_OIDC_FILE_SUFFIX=.node.js 构建出的 dist-rth 在浏览器里完整走完登录与云备份。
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
const CLIENT_SECRET = 'bridge-secret-' + crypto.randomBytes(12).toString('hex');

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'bridge-kid', alg: 'RS256', use: 'sig' };
const codes = new Map();
const tokens = new Map();
function signJwt(payload) {
  const h = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'bridge-kid' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${h}.${p}.${crypto.sign('sha256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`;
}
async function idpFetch(url, opts = {}) {
  if (url.includes('/.well-known/openid-configuration')) throw new Error('offline discovery');
  if (url.includes('/oidc/jwks')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
  if (url.includes('/oidc/token')) {
    const body = querystring.parse(String(opts.body || ''));
    const rec = codes.get(body.code);
    if (!rec || body.client_secret !== CLIENT_SECRET) return { ok: false, status: 401, text: async () => JSON.stringify({ message: 'bad_client' }) };
    codes.delete(body.code);
    const calc = crypto.createHash('sha256').update(String(body.code_verifier || '')).digest('base64url');
    if (calc !== rec.challenge) return { ok: false, status: 400, text: async () => JSON.stringify({ message: 'bad_pkce' }) };
    const now = Math.floor(Date.now() / 1000);
    const at = 'at_' + crypto.randomBytes(6).toString('hex');
    tokens.set(at, { sub: 'bridge-user-1', name: '桥接测试同学', email: null });
    return { ok: true, status: 200, text: async () => JSON.stringify({ accessToken: at, idToken: signJwt({ iss: 'https://accountapi.emoera.com/api', sub: 'bridge-user-1', aud: CLIENT_ID, exp: now + 3600, iat: now, nonce: rec.nonce }) }) };
  }
  if (url.includes('/oidc/userinfo')) {
    const u = tokens.get(String(opts.headers?.Authorization || '').replace(/^Bearer\s+/, ''));
    return u ? { ok: true, status: 200, json: async () => u } : { ok: false, status: 401, json: async () => ({}) };
  }
  throw new Error('unexpected fetch ' + url);
}
const kvStores = new Map();
class MemDB {
  constructor(n) { if (!kvStores.has(n)) kvStores.set(n, new Map()); this.s = kvStores.get(n); }
  async get(k) { return this.s.has(k) ? this.s.get(k) : null; }
  set(k, v) { this.s.set(k, String(v)); }
  delete(k) { this.s.delete(k); }
  async listKeys() { return [...this.s.keys()]; }
}

const nodeFnRoutes = {
  '/auth/login.node.js': 'login',
  '/auth/callback.node.js': 'callback',
  '/auth/me.node.js': 'me',
  '/auth/logout.node.js': 'logout',
  '/api/sync/status.node.js': 'syncStatus',
  '/api/sync/state.node.js': 'syncState',
  '/healthz.node.js': 'health',
};

let core = null;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    if (u.pathname === '/fake-idp/authorize') {
      // 严格模拟 E时代后台注册的 redirectUri（无后缀 /auth/callback）
      const code = 'code_' + crypto.randomBytes(8).toString('hex');
      codes.set(code, { challenge: u.searchParams.get('code_challenge'), nonce: u.searchParams.get('nonce') });
      const rd = u.searchParams.get('redirect_uri') || `${serverOrigin}/auth/callback`;
      const target = `${rd}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(u.searchParams.get('state') || '')}`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html><head><meta charset="utf-8"></head><body>授权中…<script>location.replace(${JSON.stringify(target)});</script></body></html>`);
      return;
    }
    if (core && nodeFnRoutes[u.pathname]) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const raw = Buffer.concat(chunks).toString('utf8');
      const query = {};
      u.searchParams.forEach((v, k) => { query[k] = v; });
      const spec = await core[nodeFnRoutes[u.pathname]]({ method: req.method, query, headers: req.headers, cookies: {}, bodyText: raw, bodyObj: req.headers['content-type']?.includes('json') && raw ? JSON.parse(raw) : null });
      const headers = { ...(spec.headers || {}) };
      if (spec.cookies?.length) headers['Set-Cookie'] = spec.cookies;
      res.writeHead(spec.status || 200, headers);
      res.end(spec.body || '');
      return;
    }
    // 模拟热铁盒 clean URL：/auth/callback（无后缀）映射到 auth/callback.html（或目录 index.html）
    const cleanMap = {
      '/auth/callback': path.join(DIST_RTH, 'auth', process.env.CLEAN_URL_MODE === 'dir' ? 'callback/index.html' : 'callback.html'),
    };
    let p = cleanMap[u.pathname] || path.join(DIST_RTH, decodeURIComponent(u.pathname) === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (p.startsWith(DIST_RTH) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!p.startsWith(DIST_RTH) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) {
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
const serverOrigin = `http://127.0.0.1:${server.address().port}`;

// 产物 bundle 后缀检查
const jsFiles = fs.readdirSync(path.join(DIST_RTH, 'assets')).filter((f) => f.endsWith('.js'));
const bundleText = jsFiles.map((f) => fs.readFileSync(path.join(DIST_RTH, 'assets', f), 'utf8')).join('\n');
const mainDistText = fs.readdirSync(path.join(ROOT, 'dist', 'assets')).filter((f) => f.endsWith('.js') && f.startsWith('index-')).map((f) => fs.readFileSync(path.join(ROOT, 'dist', 'assets', f), 'utf8')).join('\n');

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
  else { fail++; console.log(`[FAIL] ${name}`, typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 500)); }
}

check('构建产物校验：dist-rth 端点带 .node.js 后缀', bundleText.includes('.node.js') && !mainDistText.includes('.node.js'), 'suffix literal missing');
check('构建产物校验：GitHub Pages 的 dist 端点保持无后缀（不含 /auth/login.node.js）', !mainDistText.includes('/auth/login.node.js'));

const browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

for (const mode of ['html', 'dir']) {
  process.env.CLEAN_URL_MODE = mode === 'dir' ? 'dir' : '';
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  const requestedPaths = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (r.url().startsWith(serverOrigin)) requestedPaths.push(new URL(r.url()).pathname); });

  try {
    await page.goto(serverOrigin + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await page.evaluate(() => {
      document.querySelector('.intro-close')?.click();
      document.querySelector('[data-nav="settings"]')?.click();
    });
    await page.waitForFunction(() => document.body.innerText.includes('云端备份可用'), null, { timeout: 10000 });
    check(`[${mode}] 未登录探测到 retinbox 后端（请求 status.node.js）`, requestedPaths.includes('/api/sync/status.node.js'));

    await Promise.all([
      page.waitForURL((u) => u.pathname === '/' && u.origin === serverOrigin, { timeout: 20000 }),
      page.getByRole('button', { name: '使用 E时代通行证登录' }).click(),
    ]);
    // 等桥接页 location.replace('/') 完成后应用重新就绪（上述 waitForURL 可能匹配到回调前的首页，等已登录文案）
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      document.querySelector('.intro-close')?.click();
      document.querySelector('[data-nav="settings"]')?.click();
    });
    await page.waitForFunction(() => document.body.innerText.includes('已登录：') && document.body.innerText.includes('桥接测试同学'), null, { timeout: 15000 });
    check(`[${mode}] 无后缀 /auth/callback 经静态桥接页完成真实登录并识别身份`, true);

    await page.getByRole('button', { name: /☁️ 云端备份/ }).first().click();
    await page.waitForFunction(() => document.body.innerText.includes('已备份到云端（第'), null, { timeout: 20000 });
    check(`[${mode}] 登录后云端备份成功（走 sync/state.node.js）`, requestedPaths.includes('/api/sync/state.node.js'));
    check(`[${mode}] pageerror = 0`, errors.length === 0, errors.join('; '));
  } catch (e) {
    check(`[${mode}] 流程未抛异常`, false, String(e.message).slice(0, 200) + ' | url=' + page.url() + ' | body=' + (await page.locator('body').innerText().catch(() => '')).slice(0, 200));
  } finally {
    await ctx.close();
  }
}

await browser.close();
server.close();
console.log(`\nCallback bridge E2E: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
