// V4.2 云同步 + 三件套实验页 E2E（用 Playwright route 模拟 Django 后端，测试前端契约与降级）
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CHROMIUM = process.env.CHROMIUM_PATH || '/usr/bin/chromium';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = path.join(DIST, u === '/' ? 'index.html' : u);
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!p.startsWith(DIST) || !fs.existsSync(p)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`[PASS] ${name}`); }
  else { fail++; console.log(`[FAIL] ${name}`, JSON.stringify(detail)); }
}

const browser = await chromium.launch({ executablePath: CHROMIUM, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

async function bootPage(routeMode) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  let cloudStore = null;
  let putCount = 0, lastCsrf = null, lastFormat = null, getCount = 0;
  if (routeMode === 'django-authed') {
    await page.route('**/auth/me', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ authenticated: true, user: { sub: 'u-cloud-1', name: '云端文森特', email: null, picture: null }, csrfToken: 'tok-csrf-999' }) }));
    await page.route('**/api/sync/**', async route => {
      const req = route.request();
      const u = new URL(req.url());
      const reply = (status, obj) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
      if (u.pathname.endsWith('/status')) {
        return reply(200, { ok: true, loggedIn: true, backend: 'django', latestRevision: cloudStore ? cloudStore.revision : null, count: cloudStore ? 1 : 0 });
      }
      if (u.pathname.endsWith('/state') && req.method() === 'PUT') {
        putCount++;
        lastCsrf = req.headers()['x-csrftoken'] || null;
        const body = JSON.parse(req.postData() || '{}');
        lastFormat = body.format;
        if (lastCsrf !== 'tok-csrf-999') return reply(403, { detail: 'CSRF Failed' });
        cloudStore = { revision: (cloudStore?.revision || 0) + 1, data: body.data };
        return reply(200, { ok: true, revision: cloudStore.revision });
      }
      if (u.pathname.endsWith('/state') && req.method() === 'GET') {
        getCount++;
        if (!cloudStore) return reply(404, { ok: false, error: 'NO_SNAPSHOT' });
        return reply(200, { ok: true, revision: cloudStore.revision, data: cloudStore.data });
      }
      return reply(404, {});
    });
  } else if (routeMode === 'django-anon') {
    await page.route('**/auth/me', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ authenticated: false }) }));
    await page.route('**/api/sync/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ ok: false, loggedIn: false, backend: 'django' }) }));
  }

  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await page.evaluate(() => document.querySelector('.intro-close')?.click());
  await page.waitForSelector('.intro-backdrop', { state: 'detached', timeout: 8000 }).catch(() => {});
  await page.evaluate(() => document.querySelector('[data-nav="settings"]')?.click());
  await page.waitForFunction(() => document.body.innerText.includes('E时代通行证 · 账号'), null, { timeout: 10000 });
  await page.waitForTimeout(500);
  return { ctx, page, errors, stat: () => ({ putCount, lastCsrf, lastFormat, getCount }) };
}

try {
  // A：纯静态环境（无后端）→ 云按钮不出现，静默降级
  {
    const { ctx, page, errors } = await bootPage('none');
    const bodyText = await page.locator('body').innerText();
    check('A 静态环境显示账号卡片与登录入口', bodyText.includes('E时代通行证 · 账号') && bodyText.includes('未检测到登录服务'), bodyText.slice(0, 120));
    const cloudBtns = await page.getByRole('button', { name: /云端备份|从云端合并恢复/ }).count();
    check('A 纯静态环境不显示云端备份按钮（静默降级）', cloudBtns === 0, `count=${cloudBtns}`);
    check('A pageerror = 0', errors.length === 0, errors.join(';'));
    await ctx.close();
  }

  // B：Django 后端 + 已登录 → 备份 PUT 带 CSRF 与信封 → 恢复 GET 合并成功
  {
    const { ctx, page, errors, stat } = await bootPage('django-authed');
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => (b.textContent || '').includes('云端备份')), null, { timeout: 10000 });
    check('B 已登录时显示云端备份与恢复按钮', true);
    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('云端备份'));
      if (b) b.click();
    });
    await page.waitForFunction(() => document.body.innerText.includes('已备份到云端') || document.body.innerText.includes('云端备份失败'), null, { timeout: 15000 }).catch(() => {});
    const s1 = stat();
    const bodyB1 = await page.locator('body').innerText();
    check('B 点击云端备份发出带 CSRF 的 envelope PUT', s1.putCount === 1 && s1.lastCsrf === 'tok-csrf-999' && s1.lastFormat === 'mw-backup-envelope', { ...s1, matches: bodyB1.match(/.{0,12}云端.{0,40}/g), toasts: await page.evaluate(() => [...document.querySelectorAll('.toast, [class*=toast]')].map(x=>x.textContent)) });

    await page.evaluate(() => {
      const b = [...document.querySelectorAll('button')].find(x => (x.textContent || '').includes('从云端合并恢复'));
      if (b) b.click();
    });
    await page.waitForFunction(() => document.body.innerText.includes('已从云端合并恢复') || document.body.innerText.includes('从云端恢复失败'), null, { timeout: 15000 }).catch(() => {});
    const s2 = stat();
    const bodyAfter = await page.locator('body').innerText();
    check('B 从云端合并恢复触发 GET 并成功执行', s2.getCount >= 1 && bodyAfter.includes('已从云端合并恢复'), { getCount: s2.getCount, matches2: bodyAfter.match(/.{0,12}云端.{0,40}/g), toasts2: await page.evaluate(() => [...document.querySelectorAll('.toast, [class*=toast]')].map(x=>x.textContent)) });
    check('B pageerror = 0', errors.length === 0, errors.join(';'));
    await ctx.close();
  }

  // C：Django 后端但未登录 → 显示「云端备份可用」提示而不显示备份按钮
  {
    const { ctx, page, errors } = await bootPage('django-anon');
    await page.waitForFunction(() => document.body.innerText.includes('云端备份可用'), null, { timeout: 10000 }).catch(() => {});
    const txt = await page.locator('body').innerText();
    const btnCount = await page.getByRole('button', { name: /☁️ 云端备份/ }).count();
    check('C Django 未登录时提示登录后可云备份且不显示备份按钮', txt.includes('云端备份可用') && btnCount === 0, txt.slice(0, 100));
    check('C pageerror = 0', errors.length === 0, errors.join(';'));
    await ctx.close();
  }

  // D：三件套实验页 /trio/ 实测
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 850 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.goto(base + '/trio/', { waitUntil: 'domcontentloaded' });
    const t = await page.title();
    check('D /trio/ 页面加载且标题正确', t.includes('三件套'), t);
    const w0 = await page.locator('#longImg').evaluate(el => el.getBoundingClientRect().width);
    await page.locator('button[data-zoom="full"]').click();
    const w1 = await page.locator('#longImg').evaluate(el => el.getBoundingClientRect().width);
    await page.locator('button[data-zoom="in"]').click();
    const w2 = await page.locator('#longImg').evaluate(el => el.getBoundingClientRect().width);
    check('D 原生 JS 长图 100% 宽 400 且 ＋ 放大生效', Math.abs(w1 - 400) < 2 && w2 > w1 + 50, { w0, w1, w2 });
    await page.locator('#themeBtn').click();
    const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    check('D CSS 变量主题切换生效', theme === 'dark', theme);
    await page.locator('a[href="#ch3-l2"]').click();
    await page.waitForTimeout(200);
    const routeTxt = await page.locator('#routeBox').innerText();
    check('D hash 路由原生 hashchange 切换内容', routeTxt.includes('第 2 讲'), routeTxt);
    check('D /trio/ pageerror = 0', errors.length === 0, errors.join(';'));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(`\nV4.2 云同步 + 三件套 E2E 结果：${fail === 0 ? '全部通过' : '有失败'} (${pass}/${pass + fail})`);
process.exit(fail ? 1 : 0);
