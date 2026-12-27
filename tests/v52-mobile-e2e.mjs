// V5.2 手机端网页专属专项 E2E：
// 手机自动进专属壳 / 底部 4 Tab / 无侧栏 / 一题一屏 + 滑动切题 + 不练已做 / 筛选折叠 / 列表切换 /
// 安装卡片可关闭记忆 / 顶栏显式返回（替代旧边缘手势） / mobile.html 桌面机框预览 / manifest 与 SW 预缓存
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent((req.url || '/').split('?')[0]); const p = path.join(DIST, u === '/' ? 'index.html' : u); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail === undefined ? '' : ' :: ' + JSON.stringify(detail).slice(0, 200)}`); };
const errs = [];

async function closeIntro(page) {
  const btn = page.locator('.intro-actions .btn.primary').first();
  if (await btn.count()) { await btn.click(); await page.waitForTimeout(300); }
}
const touch = (sel, type, x, y) => {
  const el = document.querySelector(sel);
  return new TouchEvent(type, {
    bubbles: true, cancelable: true,
    touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: y })],
    changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: y })]
  });
};

try {
  // ========== 1. 手机访问主站自动进入专属壳 ==========
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await mctx.newPage();
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await closeIntro(page);
  await page.waitForTimeout(500);

  const shell = await page.evaluate(() => {
    const bn = [...document.querySelectorAll('.bottom-nav [data-hub]')];
    const rects = bn.map(el => el.getBoundingClientRect());
    const sb = document.querySelector('.sidebar');
    const menu = document.querySelector('.menu-btn');
    const topbar = document.querySelector('.topbar');
    const search = document.querySelector('.global-search input');
    return {
      cls: document.documentElement.className,
      sidebarHidden: !sb || getComputedStyle(sb).display === 'none',
      menuHidden: !menu || getComputedStyle(menu).display === 'none',
      bnCount: bn.length,
      bnVisible: rects.every(r => r.width > 40 && r.height >= 44 && r.bottom <= innerHeight + 1 && r.top >= innerHeight - 90),
      topbarH: topbar.getBoundingClientRect().height,
      searchFont: parseFloat(getComputedStyle(search).fontSize),
      manifest: document.getElementById('app-manifest')?.getAttribute('href') || '',
      overflowX: document.documentElement.scrollWidth - innerWidth,
      footerHidden: getComputedStyle(document.querySelector('.status-footer')).display === 'none',
      tabsText: bn.map(x => x.textContent.trim()).join('|')
    };
  });
  check('手机访问主站统一落到规范入口 mobile.html', /\/mobile\.html$/.test(new URL(page.url()).pathname), page.url());
  check('手机访问主站自动进入手机专属壳（html.mw-mobile，无侧栏/汉堡/底栏状态条）', /mw-mobile/.test(shell.cls) && shell.sidebarHidden && shell.menuHidden && shell.footerHidden, shell);
  check('底部 4 Tab 固定在可视区且单项高度 ≥ 44px', shell.bnCount === 4 && shell.bnVisible, shell);
  check('应用栏紧凑（≤60px）且搜索框 16px 防 iOS 缩放', shell.topbarH >= 48 && shell.topbarH <= 60 && shell.searchFont >= 16, { h: shell.topbarH, font: shell.searchFont });
  check('手机凭据 manifest 自动切为手机版', /manifest-mobile\.webmanifest/.test(shell.manifest), shell.manifest);
  check('手机壳首页无页面级横向溢出', shell.overflowX <= 2, shell.overflowX);

  // 1b) 安装卡片：可见 → 点 × → 消失并记忆
  check('手机壳显示「安装到手机桌面」卡片', await page.locator('[data-testid="m-install-banner"]').isVisible());
  await page.locator('[data-testid="m-install-close"]').click();
  await page.waitForTimeout(300);
  check('点 × 后安装卡片消失', await page.locator('[data-testid="m-install-banner"]').count() === 0);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await closeIntro(page);
  await page.waitForTimeout(500);
  check('刷新后安装卡片不再打扰（已记忆关闭）', await page.locator('[data-testid="m-install-banner"]').count() === 0);

  // ========== 2. 题库：一题一屏 / 上下题 / 滑动 / 做完从未做消失 / 筛选折叠 / 列表切换 ==========
  await page.evaluate(() => { location.hash = '#/bank'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
  await page.waitForSelector('.q-card', { timeout: 15000 });
  await page.waitForTimeout(900);
  const bank0 = await page.evaluate(() => ({
    cards: document.querySelectorAll('.question-list .q-card').length,
    pos: document.querySelector('[data-testid="m-focus-pos"]')?.textContent || '',
    qid: document.querySelector('.q-card')?.getAttribute('data-qid'),
    bar: !!document.querySelector('[data-testid="m-focus-bar"]'),
    toolbarVisible: (() => { const t = document.querySelector('.m-bank-toolbar'); return t ? getComputedStyle(t).display !== 'none' : false; })(),
    overflowX: document.documentElement.scrollWidth - innerWidth,
    barBottom: (() => { const b = document.querySelector('.m-focus-bar')?.getBoundingClientRect(); const n = document.querySelector('.bottom-nav')?.getBoundingClientRect(); return b && n ? Math.round(n.top - b.bottom) : null; })()
  }));
  check('题库默认一题一屏：只渲染 1 张题卡且显示 第 1 / N 题', bank0.cards === 1 && /第\s*1\s*\/\s*\d+\s*题/.test(bank0.pos) && bank0.bar, bank0);
  check('底部切题条紧贴底部 Tab 上方，无横向溢出', Math.abs(bank0.barBottom) <= 2 && bank0.overflowX <= 2, bank0);
  check('筛选区默认折叠（先看到题）', bank0.toolbarVisible === false);

  const q1 = bank0.qid;
  await page.locator('[data-testid="m-focus-next"]').click();
  await page.waitForTimeout(450);
  const q2 = await page.locator('.q-card').getAttribute('data-qid');
  const pos2 = await page.locator('[data-testid="m-focus-pos"]').innerText();
  check('点「下一题」切到下一题并更新题号', !!q2 && q2 !== q1 && /第\s*2\s*\//.test(pos2.replace(/\s+/g, ' ')) || /第\s*2\s*\/\s*\d+/.test(pos2), { q1, q2, pos2 });

  await page.locator('[data-testid="m-focus-prev"]').click();
  await page.waitForTimeout(400);
  check('点「上一题」回到第 1 题', (await page.locator('.q-card').getAttribute('data-qid')) === q1);

  // 左滑下一题
  await page.evaluate((fnBody) => {
    const el = document.querySelector('.m-focus-stage');
    const mk = (type, x) => new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: 320 })], changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: 320 })] });
    el.dispatchEvent(mk('touchstart', 320)); el.dispatchEvent(mk('touchend', 120));
  });
  await page.waitForTimeout(450);
  const qSwipe = await page.locator('.q-card').getAttribute('data-qid');
  check('在题卡上左滑切到下一题', qSwipe === q2, { qSwipe, q2 });

  // 右滑回上一题
  await page.evaluate(() => {
    const el = document.querySelector('.m-focus-stage');
    const mk = (type, x) => new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: 320 })], changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: 320 })] });
    el.dispatchEvent(mk('touchstart', 120)); el.dispatchEvent(mk('touchend', 320));
  });
  await page.waitForTimeout(450);
  check('右滑回到上一题', (await page.locator('.q-card').getAttribute('data-qid')) === q1);

  // 展开筛选 → 切未做 → 答一题后自动跳到下一道未做
  await page.locator('[data-testid="m-filter-toggle"]').click();
  await page.waitForTimeout(300);
  check('点「筛选 / 搜索」展开筛选区', await page.locator('.m-bank-toolbar').isVisible());
  const tabs = await page.locator('.v5-status-tabs button').allInnerTexts();
  check('筛选区状态页签为 全部/未做/已做/错题', tabs.join(',') === '全部,未做,已做,错题', tabs);
  await page.locator('.v5-status-tabs button[data-status="untried"]').click();
  await page.waitForTimeout(700);
  const untriedBefore = await page.locator('.q-card').getAttribute('data-qid');
  // 点第一个选项作答
  await page.locator('.q-opt').first().click();
  await page.waitForTimeout(700);
  const untriedAfter = await page.locator('.q-card').getAttribute('data-qid');
  const posAfter = await page.locator('[data-testid="m-focus-pos"]').innerText();
  check('未做筛选下答完一题：该题离开列表并自动停在下一道未做（仍是第 1 题）', untriedAfter && untriedAfter !== untriedBefore && /第\s*1\s*\//.test(posAfter.replace(/\s+/g, ' ')), { untriedBefore, untriedAfter, posAfter });

  // 切回全部 + 列表模式
  await page.locator('.v5-status-tabs button[data-status="all"]').click();
  await page.waitForTimeout(500);
  await page.locator('[data-testid="m-focus-toggle"]').click();
  await page.waitForTimeout(900);
  const listInfo = await page.evaluate(() => ({
    cards: document.querySelectorAll('.question-list .q-card').length,
    pag: !!document.querySelector('.pagination'),
    btn: document.querySelector('[data-testid="m-focus-toggle"]')?.textContent || '',
    pref: localStorage.getItem('mw_mobile_focus')
  }));
  check('切到列表模式：恢复 24 题分页且记录偏好', listInfo.cards === 24 && listInfo.pag && listInfo.btn.includes('单题模式') && listInfo.pref === '0', listInfo);
  await page.locator('[data-testid="m-focus-toggle"]').click();
  await page.waitForTimeout(800);
  check('再切回单题模式：恢复 1 题且偏好为 1', (await page.locator('.question-list .q-card').count()) === 1 && (await page.evaluate(() => localStorage.getItem('mw_mobile_focus'))) === '1');

  // ========== 3. 返回交互：旧屏幕边缘手势不再劫持返回，顶栏显式返回按钮生效（v4.5 规则变更） ==========
  await page.evaluate(() => document.querySelector('[data-hub="learn"]')?.click());
  await page.waitForFunction(() => window.__v4Route?.view === 'study', null, { timeout: 8000 });
  await page.evaluate(() => document.querySelector('[data-hub="practice"]')?.click());
  await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
  await page.waitForTimeout(500);
  // 屏幕最左侧模拟滑动：不再触发返回（与安卓系统边缘返回手势解耦）
  await page.evaluate(() => {
    const mk = (type, x) => new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 2, target: document.body, clientX: x, clientY: 400 })], changedTouches: [new Touch({ identifier: 2, target: document.body, clientX: x, clientY: 400 })] });
    window.dispatchEvent(mk('touchstart', 12)); window.dispatchEvent(mk('touchend', 130));
  });
  await page.waitForTimeout(300);
  const afterEdgeSwipe = await page.evaluate(() => window.__v4Route?.view);
  check('屏幕左缘滑动不再劫持应用返回（保持当前视图）', afterEdgeSwipe === 'bank', afterEdgeSwipe);
  // 从二级视图（公式速查）顶栏出现显式返回按钮，点击返回上一页
  await page.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
  await page.waitForFunction(() => window.__v4Route?.view === 'formula', null, { timeout: 8000 });
  await page.waitForTimeout(400);
  const backBtnCount = await page.locator('[data-testid="m-back-btn"]').count();
  check('手机二级视图顶栏提供显式返回按钮', backBtnCount === 1, backBtnCount);
  await page.locator('[data-testid="m-back-btn"]').click();
  await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
  check('顶栏返回按钮返回上一视图（公式速查 → 题库）', (await page.evaluate(() => window.__v4Route?.view)) === 'bank');

  // ========== 4. 手机壳下主要视图无横向溢出 ==========
  const views = ['kb', 'formula', 'resources', 'exam', 'analysis', 'collection', 'settings', 'about'];
  const audit = [];
  for (const v of views) {
    await page.evaluate((id) => document.querySelector(`[data-nav="${id}"]`)?.click(), v);
    await page.waitForTimeout(420);
    const r = await page.evaluate(() => ({ view: window.__v4Route?.view, overflowX: document.documentElement.scrollWidth - innerWidth }));
    audit.push({ v, ...r });
  }
  check('手机壳主要视图无页面级横向溢出', audit.every(x => x.view === x.v && x.overflowX <= 2), audit.filter(x => x.view !== x.v || x.overflowX > 2));

  // ========== 5. mobile.html：桌面打开是机框预览；手机打开也是专属壳 ==========
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const dp = await dctx.newPage();
  await dp.goto(`${base}/`, { waitUntil: 'load' });
  await dp.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  const desk = await dp.evaluate(() => ({ cls: document.documentElement.className, sidebar: getComputedStyle(document.querySelector('.sidebar')).display, bn: getComputedStyle(document.querySelector('.bottom-nav')).display }));
  check('桌面访问主站仍是桌面版（不套手机壳）', !/mw-mobile/.test(desk.cls) && desk.sidebar !== 'none' && desk.bn === 'none', desk);

  const mp = await dctx.newPage();
  await mp.goto(`${base}/mobile.html`, { waitUntil: 'load' });
  await mp.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await closeIntro(mp);
  await mp.waitForTimeout(500);
  const prev = await mp.evaluate(() => ({
    cls: document.documentElement.className,
    hint: (() => { const h = document.querySelector('.m-desktop-hint'); return h ? getComputedStyle(h).display : ''; })(),
    shellW: Math.round(document.querySelector('.app-shell').getBoundingClientRect().width),
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute('href') || '',
    sidebarHidden: getComputedStyle(document.querySelector('.sidebar')).display === 'none',
    bn: getComputedStyle(document.querySelector('.bottom-nav')).display
  }));
  check('桌面打开 mobile.html：强制手机壳 + 430px 机框 + 顶部提示', /mw-mobile-only/.test(prev.cls) && prev.hint !== 'none' && prev.shellW <= 440 && prev.sidebarHidden && prev.bn === 'flex', prev);
  check('mobile.html 引用手机版 manifest', /manifest-mobile\.webmanifest/.test(prev.manifest), prev.manifest);
  const sd = await dctx.newPage();
  await sd.goto(`${base}/manifest-mobile.webmanifest`, { waitUntil: 'load' });
  const mf = JSON.parse(await sd.locator('body').innerText());
  check('手机版 manifest：start_url=mobile.html、standalone、竖屏、3 个快捷方式', mf.start_url === './mobile.html' && mf.display === 'standalone' && mf.orientation === 'portrait' && mf.shortcuts?.length === 3, { start: mf.start_url, display: mf.display, sc: mf.shortcuts?.length });

  // ========== 6. SW 预缓存 mobile.html ==========
  const swTxt = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf8');
  check('Service Worker 预缓存包含 ./mobile.html', swTxt.includes(`'./mobile.html'`));
  check('Service Worker 离线回退区分 mobile.html / index.html', swTxt.includes("isMobileEntry") && swTxt.includes("'./mobile.html'") && swTxt.includes("'./index.html'"));

  // ========== 7. mobile.html 断网刷新仍可进入手机壳并刷题 ==========
  {
    const octx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'allow' });
    const op = await octx.newPage();
    op.on('pageerror', e => errs.push(String(e)));
    await op.goto(`${base}/mobile.html`, { waitUntil: 'load' });
    await op.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await op.evaluate(() => navigator.serviceWorker.ready);
    await op.waitForTimeout(1200);
    if (await op.locator('.intro-actions .btn.primary').count()) await op.locator('.intro-actions .btn.primary').first().click();
    await octx.setOffline(true);
    await op.reload({ waitUntil: 'load' });
    await op.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await op.evaluate(() => { location.hash = '#/bank'; });
    await op.waitForTimeout(1200);
    const off = await op.evaluate(() => ({ route: window.__v4Route?.view, cards: document.querySelectorAll('.q-card').length, shell: document.documentElement.classList.contains('mw-mobile'), ctrl: !!navigator.serviceWorker.controller }));
    check('断网刷新 mobile.html 仍进入手机壳并可刷题（SW 回退 mobile.html）', off.route === 'bank' && off.cards === 1 && off.shell && off.ctrl, off);
    await octx.setOffline(false);
    await octx.close();
  }

  check('全程无视页面异常', errs.length === 0, errs.slice(0, 3));
} catch (e) {
  console.error('E2E EXCEPTION', e);
  results.push({ name: 'exception', ok: false });
} finally {
  await browser.close();
  srv.close();
}
const pass = results.filter(r => r.ok).length;
console.log(`\nV5.2 手机端网页专属 E2E：${pass}/${results.length}`);
fs.mkdirSync(path.join(ROOT, 'artifacts'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'artifacts', 'v52-mobile-e2e-report.json'), JSON.stringify({ pass: pass === results.length, results, timestamp: new Date().toISOString() }, null, 2));
process.exit(pass === results.length ? 0 : 1);
