#!/usr/bin/env node
/**
 * 热铁盒（rth1）整站根路径部署门禁
 *
 * 与 scripts/check-v45-gates.mjs 互补：那份门禁把 dist 挂在 /math-workbench/ 子路径（GitHub Pages 项目页），
 * 这份把 dist 挂在站点根 `/`（热铁盒 https://math-developer.rth1.xyz/ 就是这样部署的），
 * 专门守「根路径下相对路径 / PWA manifest / about 入口 / 手机跳转 / OIDC 豁免」不再回归。
 *
 * 全程本地静态服务 + mock 后端（auth / api / *.node.js），不访问真实 E时代或热铁盒服务。
 * 用法：node scripts/check-rth-root.mjs        （退出码 0 全过；1 有失败）
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.resolve(process.env.RTH_DIST || path.join(ROOT, 'dist'));
const results = [];
const record = (group, name, ok, detail = '') => {
  results.push({ group, name, ok: !!ok });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${group} · ${name}${detail !== '' ? ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 200) : ''}`);
};

const REQUIRED = [
  'index.html', 'mobile.html', 'sw.js', 'manifest.webmanifest', 'manifest-mobile.webmanifest',
  'about.html', 'about.css', 'about.js', 'about-media/donate-wechat.png',
  'check.html', 'healthz.node.js',
  'auth/login.node.js', 'auth/callback.node.js', 'auth/me.node.js', 'auth/logout.node.js',
  'api/sync/status.node.js', 'api/sync/state.node.js', 'api/sync/events.node.js',
];

// ---------- 1. 静态检查 ----------
for (const rel of REQUIRED) {
  record('1.静态', `dist 必含 ${rel}`, fs.existsSync(path.join(DIST, rel)));
}
// 版本号来源是仓库根 version.json（不进 dist，构建期打进前端包）
const vjson = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
record('1.静态', 'version.json 为 4.5.0 / 50400', vjson.versionName === '4.5.0' && vjson.versionCode === 50400, `${vjson.versionName}/${vjson.versionCode}`);

for (const html of ['index.html', 'mobile.html', 'about.html']) {
  const txt = fs.readFileSync(path.join(DIST, html), 'utf8');
  const bad = (txt.match(/(?:href|src)="\/(?!\/)[^"]*"/g) || []);
  record('1.静态', `${html} 无指向域名根的站内绝对路径`, bad.length === 0, bad.slice(0, 4));
}
const chk = fs.readFileSync(path.join(DIST, 'check.html'), 'utf8');
record('1.静态', 'check.html 为自检中心页面（含一键自检，根路径部署专用）', chk.includes('一键自检中心'));
record('1.静态', 'index.html 不再引用 about-entry.js', !fs.readFileSync(path.join(DIST, 'index.html'), 'utf8').includes('about-entry.js'));

// 构建期 OIDC 后缀：build:rth 产物里主包必须带 .node.js 常量
{
  const assets = fs.readdirSync(path.join(DIST, 'assets'));
  const mainJs = assets.filter((f) => /^main-.*\.js$/.test(f)).map((f) => fs.readFileSync(path.join(DIST, 'assets', f), 'utf8')).join('');
  record('1.静态', 'build:rth 主包含 ".node.js" 后缀常量（登录/同步请求走云函数）', mainJs.includes('".node.js"'));
  record('1.静态', '主包内版本标识含 v4.5', mainJs.includes('v4.5'));
  const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
  record('1.静态', 'sw.js 缓存键为 4.5.0 且保留 auth/api 放行', sw.includes('math-wb-v4-4.5.0-') && sw.includes('/auth/') && sw.includes('/api/'));
}

// ---------- 2. 根路径静态服务器 ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.pdf': 'application/pdf',
};
const srv = http.createServer((req, res) => {
  try {
    const u = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = decodeURIComponent(u.pathname);
    let rel = pathname.replace(/^\/+/, '');
    if (!rel || rel.endsWith('/')) rel = 'index.html';
    const p = path.resolve(DIST, rel);
    if (!p.startsWith(DIST + path.sep)) { res.writeHead(403); res.end(); return; }
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${srv.address().port}`;

// ---------- 3. manifest（根路径解析） ----------
for (const mfName of ['manifest.webmanifest', 'manifest-mobile.webmanifest']) {
  const mfUrl = `${ORIGIN}/${mfName}`;
  const r = await fetch(mfUrl);
  const mf = await r.json();
  const scope = new URL(mf.scope || './', mfUrl);
  const start = new URL(mf.start_url || './', mfUrl);
  const relativeOnly = !/^(?:\/|[a-z]+:)/i.test(mf.scope || './') && !/^(?:\/|[a-z]+:)/i.test(mf.start_url || './');
  const startInScope = start.href.startsWith(scope.href);
  const sr = await fetch(start.href);
  let iconsOk = true;
  for (const ic of mf.icons || []) {
    const ir = await fetch(new URL(ic.src, mfUrl).href);
    const buf = Buffer.from(await ir.arrayBuffer());
    if (ir.status !== 200 || !(buf[0] === 0x89 && buf[1] === 0x50)) iconsOk = false;
  }
  record('2.PWA', `${mfName} 的 start_url/scope 为相对路径且在根下可解析`, relativeOnly && startInScope && sr.status === 200 && iconsOk,
    { scope: mf.scope, start: mf.start_url, startStatus: sr.status, iconsOk });
}

// ---------- 4. 浏览器验收 ----------
const exePath = fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined;
const browser = await chromium.launch({ executablePath: exePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
async function mockBackend(ctx) {
  await ctx.route('**/auth/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: false, user: null }) }));
  await ctx.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, supported: false, loggedIn: false }) }));
  await ctx.route('**/healthz.node.js', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, backend: 'retinbox' }) }));
  await ctx.route('**/*.node.js', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false }) }));
}
async function closeIntro(page) {
  const btn = page.locator('.intro-actions .btn.primary').first();
  if (await btn.count()) { try { await btn.click({ timeout: 3000 }); } catch {} }
}

// 4.1 桌面：引导页 & 关于页的「了解我们」入口 + 点击落到 about.html
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await mockBackend(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`${ORIGIN}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 35000 });
  await page.waitForTimeout(300);

  const introEntry = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.intro-actions [data-about-entry]')];
    return els.map((el) => ({ attr: el.getAttribute('data-about-entry'), href: el.getAttribute('href'), abs: el.href, text: el.textContent.trim() }));
  });
  record('3.桌面', '引导页恰有 1 个「了解我们」入口且指向 ./about.html',
    introEntry.length === 1 && introEntry[0].attr === 'intro' && introEntry[0].href === './about.html' && introEntry[0].abs === `${ORIGIN}/about.html`,
    introEntry);

  await closeIntro(page);
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const vis = [...document.querySelectorAll('.sidebar .nav-item[data-nav="about"]')].find((el) => el.getBoundingClientRect().width > 0);
    (vis || document.querySelector('[data-nav="about"]'))?.click();
  });
  await page.waitForFunction(() => window.__v4Route?.view === 'about', null, { timeout: 8000 });
  await page.waitForTimeout(400);
  const aboutEntry = await page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-about-entry]')];
    return els.map((el) => ({ attr: el.getAttribute('data-about-entry'), href: el.getAttribute('href'), abs: el.href, text: el.textContent.trim() }));
  });
  record('3.桌面', '关于我们页恰有 1 个「了解我们」入口且指向 ./about.html',
    aboutEntry.length === 1 && aboutEntry[0].attr === 'about' && aboutEntry[0].href === './about.html' && aboutEntry[0].abs === `${ORIGIN}/about.html`,
    aboutEntry);

  // 点击进入 about.html 并检查渲染
  await Promise.all([
    page.waitForURL('**/about.html', { timeout: 15000 }),
    page.locator('[data-about-entry]').first().click(),
  ]);
  await page.waitForLoadState('load');
  await page.waitForTimeout(300);
  // 收款码图片在页面底部且 loading=lazy，滚到底等它真正加载
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForFunction(() => {
    const img = document.querySelector('img[alt="微信收款码"]');
    return !!img && img.complete && img.naturalWidth > 0;
  }, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(200);
  const aboutInfo = await page.evaluate(() => {
    const img = document.querySelector('img[alt="微信收款码"]');
    return {
      path: location.pathname,
      title: document.title,
      tag: document.querySelector('.b-tag')?.textContent.trim() || '',
      imgSrc: img ? img.getAttribute('src') : null,
      imgOk: !!img && img.complete && img.naturalWidth > 0,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  record('3.桌面', '点击入口落到根路径 /about.html，版本小标 v4.5，收款码相对路径加载成功',
    aboutInfo.path === '/about.html' && aboutInfo.title.includes('关于本站') && aboutInfo.tag === '数学工作台 · v4.5' &&
    aboutInfo.imgSrc === './about-media/donate-wechat.png' && aboutInfo.imgOk && aboutInfo.overflowX <= 2, aboutInfo);
  record('3.桌面', '桌面全程无 pageerror', errs.length === 0, errs.slice(0, 2));
  await ctx.close();
} catch (e) {
  record('3.桌面', '浏览器验收执行异常', false, String(e && e.message || e).slice(0, 200));
}

// 4.2 手机：访问根路径自动跳 mobile.html；OIDC 参数与 ?desktop=1 豁免保留
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mockBackend(ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));

  await page.goto(`${ORIGIN}/#/bank`, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const homeLanding = page.url();
  record('4.手机', '手机访问根路径 / 自动落到 /mobile.html 并保留 hash', homeLanding.includes('/mobile.html') && homeLanding.endsWith('#/bank'), homeLanding);

  await page.goto(`${ORIGIN}/index.html?code=TEST_CODE&state=TEST_STATE#/bank`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  const cb = await page.evaluate(() => ({ path: location.pathname, code: new URLSearchParams(location.search).get('code'), state: new URLSearchParams(location.search).get('state') }));
  record('4.手机', '带 OIDC 回调参数 (code/state) 时不跳转且参数保留', cb.path.endsWith('/index.html') && cb.code === 'TEST_CODE' && cb.state === 'TEST_STATE', cb);

  await page.goto(`${ORIGIN}/index.html?desktop=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(500);
  const desk = await page.evaluate(() => ({ path: location.pathname, mobileCls: document.documentElement.classList.contains('mw-mobile'), search: location.search }));
  record('4.手机', '?desktop=1 强制桌面不跳转', desk.path.endsWith('/index.html') && !desk.mobileCls, desk);

  // check.html 自检页可打开
  await page.goto(`${ORIGIN}/check.html`, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const checkPage = await page.evaluate(() => ({ hasTitle: document.title.includes('自检中心'), text: (document.body.textContent || '').includes('一键自检中心'), path: location.pathname }));
  record('4.手机', 'check.html 在根路径下可打开并渲染自检中心', checkPage.path === '/check.html' && checkPage.hasTitle && checkPage.text, checkPage);
  record('4.手机', '手机端全程无 pageerror', errs.length === 0, errs.slice(0, 2));
  await ctx.close();
} catch (e) {
  record('4.手机', '手机浏览器验收执行异常', false, String(e && e.message || e).slice(0, 200));
}

await browser.close();
srv.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n===== 热铁盒根路径门禁：${results.length - failed.length}/${results.length} 通过，${failed.length} 失败 =====`);
process.exit(failed.length ? 1 : 0);
