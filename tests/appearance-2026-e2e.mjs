/**
 * 2026 外观焕新专项 E2E
 * 覆盖：
 * 1. 晴空/青砚/星轨三套配色卡片切换与默认晴空、浅色/深色组合色值与 WCAG 按钮文字对比度（≥4.5）、刷新持久化
 * 2. 数学名言飘字 flyOn：默认开启、初始即在视口内分布、真实随时间漂移、pointer-events:none、开关关闭/开启即时生效
 * 3. 顶部名言条 quoteOn：开启显示、点击「换一句」切换内容、关闭隐藏
 * 4. 桌面侧栏完全收纳：顶栏按钮收起后正文全宽、左缘悬停拉出抽屉、点菜单自动收回且防热区重复触发、
 *    鼠标离开自动收回、抽屉内「固定展开」、顶栏按钮与设置页开关双向同步
 * 5. 手机专属壳保持无侧栏、无桌面收纳按钮、不显示桌面飘字且零横向溢出；全程 0 JS pageerror
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'artifacts', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  const p = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(4299, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:4299';

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 220) : ''}`);
}

const pageErrors = [];

async function domClickVisibleNav(page, navId) {
  await page.evaluate((id) => {
    const b = document.querySelector(`.sidebar-nav .nav-item[data-nav="${id}"]`);
    if (b) b.click();
  }, navId);
  await page.waitForTimeout(450);
}

async function gotoAppearance(page) {
  await domClickVisibleNav(page, 'settings');
  await page.evaluate(() => {
    const blk = document.querySelector('[data-set-block="appearance"]');
    if (blk) blk.scrollIntoView({ block: 'start' });
  });
  await page.waitForTimeout(250);
}

async function clickSwitch(page, label) {
  const ok = await page.evaluate((lbl) => {
    const rows = [...document.querySelectorAll('.toggle-row')];
    const row = rows.find(r => (r.querySelector('.tr-l')?.textContent || '').trim() === lbl);
    const btn = row ? row.querySelector('button[role="switch"]') : null;
    if (btn) { btn.click(); return true; }
    return false;
  }, label);
  if (!ok) throw new Error(`switch not found: ${label}`);
  await page.waitForTimeout(350);
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const page = await ctx.newPage();
  page.on('pageerror', e => pageErrors.push(String(e)));
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => (x.innerText || '').includes('开始学习之旅'));
    if (b) b.click();
  });
  await page.waitForTimeout(600);

  // 1. 默认晴空与三套配色
  const initial = await page.evaluate(() => ({
    palette: document.documentElement.dataset.palette,
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase(),
  }));
  check('默认配色为晴空 sky 且主色 #145ADA', initial.palette === 'sky' && initial.accent === '#145ada', initial);

  await gotoAppearance(page);
  const cardCount = await page.locator('[data-testid="palette-picker"] [data-palette-option]').count();
  check('外观设置区展示 3 张配色卡片（晴空/青砚/星轨）', cardCount === 3, { cardCount });
  await page.screenshot({ path: path.join(SHOTS, '2026-appearance-picker.png'), timeout: 15000 });

  const expected = {
    sky: { light: '#145ada', dark: '#88c6ff' },
    ink: { light: '#166551', dark: '#9cd3ba' },
    orbit: { light: '#6442c7', dark: '#c3b3ff' },
  };
  for (const pid of ['sky', 'ink', 'orbit']) {
    await page.evaluate(id => document.querySelector(`[data-palette-option="${id}"]`)?.click(), pid);
    await page.waitForTimeout(300);
    const light = await page.evaluate(() => ({
      pal: document.documentElement.dataset.palette,
      theme: document.documentElement.dataset.theme,
      accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase(),
    }));
    await page.evaluate(() => document.querySelector('button[aria-label="切换为深色"]')?.click());
    await page.waitForTimeout(300);
    const dark = await page.evaluate(() => {
      const el = document.querySelector('.topbar-actions .oidc-top-btn') || document.querySelector('.btn.primary');
      const cs = getComputedStyle(el);
      const lum = (str) => {
        const m = (str.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
        const [r, g, b] = m.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const L1 = lum(cs.color), L2 = lum(cs.backgroundColor);
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      return {
        theme: document.documentElement.dataset.theme,
        accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toLowerCase(),
        ratio: Number(ratio.toFixed(2)),
      };
    });
    check(`配色 ${pid} 浅色主色正确`, light.pal === pid && light.theme === 'light' && light.accent === expected[pid].light, light);
    check(`配色 ${pid} 深色主色正确且按钮对比度 ≥ 4.5`, dark.theme === 'dark' && dark.accent === expected[pid].dark && dark.ratio >= 4.5, dark);
    await page.evaluate(() => document.querySelector('button[aria-label="切换为浅色"]')?.click());
    await page.waitForTimeout(250);
  }

  // 持久化
  await page.evaluate(() => document.querySelector('[data-palette-option="ink"]')?.click());
  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const persistedPal = await page.evaluate(() => document.documentElement.dataset.palette);
  check('配色选择刷新后持久化保留（ink）', persistedPal === 'ink', { persistedPal });

  await gotoAppearance(page);
  await page.evaluate(() => document.querySelector('[data-palette-option="sky"]')?.click());
  await page.waitForTimeout(250);

  // 2. 名言飘字
  await domClickVisibleNav(page, 'study');
  const flyInit = await page.evaluate(() => {
    const box = document.querySelector('[data-testid="fly-quotes"]');
    const spans = [...document.querySelectorAll('[data-testid="fly-quotes"] span')];
    const inView = spans.filter(s => { const r = s.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; }).length;
    return {
      exists: !!box, count: spans.length, inView,
      pe: spans[0] ? getComputedStyle(spans[0]).pointerEvents : null,
      firstLeft: spans[0] ? spans[0].getBoundingClientRect().left : null,
    };
  });
  await page.waitForTimeout(1500);
  const flyMove = await page.evaluate(() => {
    const s = document.querySelector('[data-testid="fly-quotes"] span');
    return s ? s.getBoundingClientRect().left : null;
  });
  check('名言飘字默认开启：多条名言可见、至少 6 条在视口内且 pointer-events:none', flyInit.exists && flyInit.count >= 10 && flyInit.inView >= 6 && flyInit.pe === 'none', { exists: flyInit.exists, count: flyInit.count, inView: flyInit.inView, pe: flyInit.pe });
  check('名言飘字真实随时间移动（非静止假动画）', flyMove !== null && flyInit.firstLeft !== null && Math.abs(flyMove - flyInit.firstLeft) > 8, { movedPx: Number((flyMove - flyInit.firstLeft).toFixed(1)) });

  await gotoAppearance(page);
  await clickSwitch(page, '数学名言飘字');
  const flyOffCount = await page.locator('[data-testid="fly-quotes"]').count();
  await clickSwitch(page, '数学名言飘字');
  const flyOnCount = await page.locator('[data-testid="fly-quotes"]').count();
  check('设置页「数学名言飘字」开关可关闭再开启', flyOffCount === 0 && flyOnCount === 1, { flyOffCount, flyOnCount });

  // 3. 顶部名言条
  await clickSwitch(page, '顶部名言条');
  const qb1 = await page.locator('[data-testid="quote-banner"] .mq-q').innerText();
  await page.evaluate(() => document.querySelector('[data-testid="quote-next-btn"]')?.click());
  await page.waitForTimeout(200);
  const qb2 = await page.locator('[data-testid="quote-banner"] .mq-q').innerText();
  check('顶部名言条开关开启后展示且点「换一句」切换名言', !!qb1 && !!qb2 && qb1 !== qb2, { qb1: qb1.slice(0, 20), qb2: qb2.slice(0, 20) });
  await clickSwitch(page, '顶部名言条');
  const qbOff = await page.locator('[data-testid="quote-banner"]').count();
  check('顶部名言条开关关闭后隐藏', qbOff === 0, { qbOff });

  // 4. 侧栏完全收纳
  await domClickVisibleNav(page, 'study');
  const sbBase = await page.evaluate(() => Math.round(document.querySelector('.main-column').getBoundingClientRect().left));
  check('桌面侧栏默认展开时正文左边距为 224px', sbBase === 224, { sbBase });

  await page.evaluate(() => document.querySelector('[data-testid="sidebar-toggle-btn"]')?.click());
  await page.waitForTimeout(450);
  const collapsed = await page.evaluate(() => ({
    mainLeft: Math.round(document.querySelector('.main-column').getBoundingClientRect().left),
    sbRight: Math.round(document.querySelector('.sidebar').getBoundingClientRect().right),
    overflowX: document.documentElement.scrollWidth - innerWidth,
  }));
  check('顶栏按钮收起后：侧栏完全滑出隐藏、正文区全宽（marginLeft=0）且无横向溢出', collapsed.mainLeft === 0 && collapsed.sbRight <= 0 && collapsed.overflowX <= 1, collapsed);
  await page.screenshot({ path: path.join(SHOTS, '2026-sidebar-collapsed.png'), timeout: 15000 });

  await page.mouse.move(4, 320);
  await page.waitForTimeout(450);
  const peek = await page.evaluate(() => ({
    hasClass: document.querySelector('.sidebar').classList.contains('sb-peek'),
    left: Math.round(document.querySelector('.sidebar').getBoundingClientRect().left),
    right: Math.round(document.querySelector('.sidebar').getBoundingClientRect().right),
  }));
  check('鼠标移到左边缘时临时拉出抽屉侧栏', peek.hasClass && peek.left === 0 && peek.right >= 220, peek);
  await page.screenshot({ path: path.join(SHOTS, '2026-sidebar-peek.png'), timeout: 15000 });

  await page.evaluate(() => document.querySelector('.sidebar-nav .nav-item[data-nav="formula"]')?.click());
  await page.waitForTimeout(900);
  const afterNav = await page.evaluate(() => ({
    peek: document.querySelector('.sidebar').classList.contains('sb-peek'),
    sbRight: Math.round(document.querySelector('.sidebar').getBoundingClientRect().right),
    mainLeft: Math.round(document.querySelector('.main-column').getBoundingClientRect().left),
  }));
  check('抽屉内点击导航后自动收回且不因鼠标仍在左缘而重开', !afterNav.peek && afterNav.sbRight <= 0 && afterNav.mainLeft === 0, afterNav);

  await page.mouse.move(500, 400);
  await page.waitForTimeout(200);
  await page.mouse.move(4, 320);
  await page.waitForTimeout(400);
  const rePeek = await page.evaluate(() => document.querySelector('.sidebar').classList.contains('sb-peek'));
  await page.mouse.move(900, 450);
  await page.waitForTimeout(800);
  const leaveClosed = await page.evaluate(() => ({
    peek: document.querySelector('.sidebar').classList.contains('sb-peek'),
    sbRight: Math.round(document.querySelector('.sidebar').getBoundingClientRect().right),
  }));
  check('鼠标移出左缘后可重新拉出，移入正文后抽屉自动收回', rePeek && !leaveClosed.peek && leaveClosed.sbRight <= 0, { rePeek, leaveClosed });

  await page.mouse.move(4, 320);
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-testid="pin-sidebar-btn"]')?.click());
  await page.waitForTimeout(450);
  const pinned = await page.evaluate(() => ({
    collapsedClass: document.querySelector('.app-shell').classList.contains('sidebar-collapsed'),
    sbLeft: Math.round(document.querySelector('.sidebar').getBoundingClientRect().left),
    sbW: Math.round(document.querySelector('.sidebar').getBoundingClientRect().width),
    mainLeft: Math.round(document.querySelector('.main-column').getBoundingClientRect().left),
  }));
  check('抽屉内点「固定展开侧栏」后正式展开固定', !pinned.collapsedClass && pinned.sbLeft === 0 && pinned.sbW === 224 && pinned.mainLeft === 224, pinned);

  await page.evaluate(() => document.querySelector('[data-testid="sidebar-toggle-btn"]')?.click());
  await page.waitForTimeout(400);
  await gotoAppearance(page);
  const syncChecked = await page.evaluate(() => {
    const row = [...document.querySelectorAll('.toggle-row')].find(r => (r.querySelector('.tr-l')?.textContent || '').trim() === '收纳桌面侧栏');
    return row?.querySelector('button[role="switch"]')?.getAttribute('aria-checked');
  });
  await clickSwitch(page, '收纳桌面侧栏');
  const afterSyncOff = await page.evaluate(() => ({
    cls: document.querySelector('.app-shell').classList.contains('sidebar-collapsed'),
    mainLeft: Math.round(document.querySelector('.main-column').getBoundingClientRect().left),
  }));
  check('顶栏收起后设置开关同步为开启；关闭设置开关恢复展开', syncChecked === 'true' && !afterSyncOff.cls && afterSyncOff.mainLeft === 224, { syncChecked, afterSyncOff });

  // 5. 手机壳零影响
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const mp = await mctx.newPage();
  mp.on('pageerror', e => pageErrors.push(String(e)));
  await mp.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await mp.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  await mp.waitForTimeout(800);
  const mAudit = await mp.evaluate(() => {
    const sb = document.querySelector('.sidebar');
    const tb = document.querySelector('.sb-toggle-btn');
    return {
      cls: document.documentElement.className,
      sbDisplay: sb ? getComputedStyle(sb).display : 'none',
      toggleShown: tb ? getComputedStyle(tb).display !== 'none' : false,
      overflowX: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check('手机专属壳保持无侧栏、无桌面折叠按钮且无横向溢出', /mw-mobile/.test(mAudit.cls) && mAudit.sbDisplay === 'none' && !mAudit.toggleShown && mAudit.overflowX <= 2, mAudit);

  // 手机端飘字开关也是真开关（非隐藏假按钮）
  const mobileFlyDefault = await mp.evaluate(() => {
    const f = document.querySelector('.fly-quotes');
    return f ? { count: f.querySelectorAll('span').length, display: getComputedStyle(f).display } : { count: 0, display: 'none' };
  });
  await mp.evaluate(() => { document.querySelector('[data-hub="me"]')?.click(); });
  await mp.waitForTimeout(500);
  await mp.evaluate(() => {
    const t = [...document.querySelectorAll('button')].find(x => (x.innerText || '').trim() === '外观与专注' && x.getClientRects().length);
    if (t) t.click();
  });
  await mp.waitForTimeout(400);
  const mToggleExists = await mp.evaluate(() => [...document.querySelectorAll('.toggle-row .tr-l')].some(e => (e.textContent || '').trim() === '数学名言飘字'));
  if (mToggleExists) {
    await clickSwitch(mp, '数学名言飘字');
  }
  const mFlyAfterOff = await mp.locator('.fly-quotes').count();
  check('手机端默认可见淡色飘字且「数学名言飘字」开关真实生效（无假开关）', mobileFlyDefault.count >= 8 && mobileFlyDefault.display !== 'none' && mToggleExists && mFlyAfterOff === 0, { mobileFlyDefault, mToggleExists, mFlyAfterOff });

  check('全流程 JS pageerror 为 0', pageErrors.length === 0, pageErrors.slice(0, 5));
} catch (e) {
  check('测试脚本异常终止', false, String(e && e.stack || e).slice(0, 300));
} finally {
  await browser.close();
  server.close();
}

const failed = checks.filter(c => !c.ok);
console.log(`\n2026 外观焕新专项 E2E：${failed.length === 0 ? '全部通过' : '存在失败'} (${checks.length - failed.length}/${checks.length})`);
process.exit(failed.length === 0 ? 0 : 1);
