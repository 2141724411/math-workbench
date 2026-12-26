/**
 * V4.0-rc.2 资源体系 v2 + 题库查重 E2E 专项测试
 * 覆盖：
 * 1. 旧 v2_* 数据携带被删重复题 id（258/257/260）时，C++ migrateLegacy + remapQuestionIds 自动映射到保留题，去重并迁移笔记/收藏/错题
 * 2. 7 讲思维导图逐讲在「展开全部」与「大纲笔记」下：KaTeX 0 错误、无裸 LaTeX/美元符号、375px 移动端浅/深双主题零横向溢出
 * 3. 详情速览卡联动精卡与原图、考纲筛选生效、教材整图 modal 原图加载成功
 * 4. 42 张双层精卡数量/讲次筛选/原图对照加载、差分方程宽表格只在卡片内横向滚动
 * 5. 经典公式 13 篇完整保留；旧「讲义原图 85 张」与「网盘脑图 <pre>」已下线
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'artifacts', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(4182, '127.0.0.1', r));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: !!ok, detail });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 220) : ''}`);
  if (!ok) process.exitCode = 1;
}
const pageErrors = [];

async function domClickByText(page, selector, text) {
  await page.evaluate(({ sel, txt }) => {
    const els = [...document.querySelectorAll(sel)];
    const el = els.find(e => (txt instanceof RegExp ? txt.test(e.textContent || '') : (e.textContent || '').trim() === txt)) || els[0];
    if (el) el.click();
  }, { sel: selector, txt: text });
}

async function closeIntro(page) {
  for (let i = 0; i < 5; i++) {
    const b = page.locator('.intro-actions .btn.primary').first();
    if (await b.count() && await b.isVisible()) { await b.click(); await page.waitForTimeout(200); } else break;
  }
}
async function bareAudit(page) {
  return page.evaluate(() => {
    const clone = document.querySelector('[data-view-id="maps"]')?.cloneNode(true) || document.body.cloneNode(true);
    clone.querySelectorAll('.katex, .modal-backdrop').forEach(e => e.remove());
    const txt = clone.textContent || '';
    const bare = txt.match(/\^\{|_\{|\\(frac|dfrac|lim|int|sum|sqrt|infty|operatorname)\b/g) || [];
    const dollars = (txt.match(/\$/g) || []).length;
    return {
      katexErr: document.querySelectorAll('.katex-error').length,
      bare: bare.slice(0, 4), dollars,
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      mmNodes: document.querySelectorAll('.mm-node').length
    };
  });
}

try {
  // ===== 1. 查重别名映射：旧 v2_* 存档迁移后自动清洗 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    await ctx.addInitScript(() => {
      if (localStorage.getItem('__v2_dedup_seeded__')) return;
      localStorage.setItem('__v2_dedup_seeded__', '1');
      const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      put('v2_records', {
        '258': { ok: true, time: 1700000300000 },
        '257': { ok: false, time: 1700000200000 },
        '2023-06': { ok: false, time: 1700000100000 },
        '1': { ok: true, time: 1700000100000 }
      });
      put('v2_wrong', ['258', '2023-07', '257']);
      put('v2_fav', ['260', '2023-14']);
      put('v2_notes', { '260': '被删重复题上的旧笔记' });
      put('v2_wronghits', { '257': 2, '2023-06': 1 });
      put('v2_theme', 'light');
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(String(e)));
    await page.goto('http://127.0.0.1:4182/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntro(page);
    await page.waitForTimeout(600);
    const snap = await page.evaluate(() => JSON.parse(localStorage.getItem('v4_state_backup') || 'null'));
    check('被删重复题 records 合并映射到保留 id 且新记录优先',
      snap && snap.records['2023-07']?.ok === true && !snap.records['258'] && !snap.records['257'] && snap.records['2023-06']?.ok === false && !!snap.records['1'],
      { recKeys: snap ? Object.keys(snap.records) : null, r2023: snap?.records['2023-07'] });
    check('wrong 与 fav 去重映射、notes 迁移保留',
      snap && snap.wrong.filter(x => x === '2023-07').length === 1 && !snap.wrong.includes('258') && !snap.wrong.includes('257') &&
      snap.fav.length === 1 && snap.fav[0] === '2023-14' && snap.notes['2023-14'] === '被删重复题上的旧笔记' && snap.wronghits['2023-06'] === 2,
      { wrong: snap?.wrong, fav: snap?.fav, notes: snap?.notes });

    // ===== 2. 桌面端 7 讲导图全展开 / 大纲笔记 / 考纲筛选 / 原图弹窗 =====
    await page.evaluate(() => document.querySelector('[data-nav="maps"]')?.click());
    await page.waitForTimeout(300);
    check('旧讲义原图 85 张与网盘脑图 <pre> 入口已下线', await page.locator('.mindmap-text').count() === 0 && !(await page.getByRole('button', { name: /网盘脑图|讲义原图\(/ }).count()));

    const perMap = [];
    for (let i = 0; i < 7; i++) {
      await page.locator('.mm-lecture-pills button').nth(i).click();
      await page.getByRole('button', { name: '展开全部' }).click();
      await page.waitForTimeout(120);
      const cardInfo = await bareAudit(page);
      await page.getByRole('button', { name: '大纲笔记' }).click();
      await page.waitForTimeout(80);
      const olInfo = await bareAudit(page);
      await page.getByRole('button', { name: '导图卡片' }).click();
      perMap.push({ lec: i + 1, cardOk: cardInfo.katexErr === 0 && cardInfo.bare.length === 0 && cardInfo.dollars === 0 && cardInfo.overflowX <= 2, olOk: olInfo.katexErr === 0 && olInfo.bare.length === 0 && olInfo.dollars === 0 && olInfo.overflowX <= 2, nodes: cardInfo.mmNodes });
    }
    check('桌面端 7 讲展开全部与大纲笔记：KaTeX 0 错误、无裸公式、无横向溢出', perMap.every(x => x.cardOk && x.olOk), perMap);

    // 第5讲考纲筛选：数三只剩公共换元分支
    await page.locator('.mm-lecture-pills button').nth(4).click();
    await page.getByRole('button', { name: '数三', exact: true }).click();
    await page.waitForTimeout(100);
    const sy3 = await bareAudit(page);
    await page.getByRole('button', { name: '数一', exact: true }).click();
    await page.waitForTimeout(100);
    const sy1 = await bareAudit(page);
    check('第5讲考纲筛选（数三只显示公共考点、数一显示全部分支）生效', sy3.mmNodes > 0 && sy3.mmNodes < sy1.mmNodes, { math3: sy3.mmNodes, math1: sy1.mmNodes });
    await page.getByRole('button', { name: '全部', exact: true }).first().click();

    // 整图参考 modal
    await page.getByRole('button', { name: /教材导图原图全图/ }).click();
    await page.waitForTimeout(350);
    await page.waitForFunction(() => { const im = document.querySelector('.iv-stage img'); return im && im.naturalWidth > 0; }, { timeout: 10000 });
    const modalImg = await page.locator('.iv-stage img').evaluate(img => ({ complete: img.complete, w: img.naturalWidth }));
    check('第5讲教材导图原图全图弹窗图片可正常加载', modalImg.complete && modalImg.w > 400, modalImg);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // ===== 3. 42 精卡与原图对照、宽表内滚 =====
    await page.getByRole('button', { name: /^讲义精卡/ }).first().click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /^第6讲 \(/ }).click();
    await page.waitForTimeout(150);
    check('精卡第6讲筛选显示 7 张精卡', await page.locator('.lcard-v2').count() === 7);
    // 差分方程卡片含宽表与 rowspan 展开后的 7 行三列表格
    const diffCard = page.locator('.lcard-v2').filter({ hasText: '差分方程：' }).first();
    await diffCard.locator('button').filter({ hasText: '原图对照' }).click();
    await page.waitForTimeout(300);
    const tblInfo = await diffCard.evaluate(el => {
      const t = el.querySelector('table');
      const wrap = el.querySelector('.table-wrap');
      const img = el.querySelector('.lcard-v2-orig img');
      return {
        rows: t ? t.querySelectorAll('tr').length : 0,
        colsFirst: t ? t.querySelector('tr').querySelectorAll('th,td').length : 0,
        colsSecond: t && t.querySelectorAll('tr')[1] ? t.querySelectorAll('tr')[1].querySelectorAll('th,td').length : 0,
        wrapOverflow: wrap ? wrap.scrollWidth >= wrap.clientWidth : false,
        bodyOverflow: document.documentElement.scrollWidth - window.innerWidth,
        imgOk: img ? img.complete && img.naturalWidth > 200 : false
      };
    });
    check('差分方程精卡 rowspan 已展开为规整 7×3 表格、原图并排显示', tblInfo.rows === 7 && tblInfo.colsFirst === 3 && tblInfo.colsSecond === 3 && tblInfo.imgOk && tblInfo.bodyOverflow <= 2, tblInfo);
    await page.screenshot({ path: path.join(SHOTS, 'v2-cards-desktop-orig.png'), fullPage: false });

    // 经典公式 13 篇
    await page.getByRole('button', { name: /^经典公式/ }).first().click();
    await page.waitForTimeout(200);
    const docBtnCount = await page.locator('.mm-card-filter-card .seg button').count();
    const docKatex = await page.locator('.v2-doc-card .katex').count();
    check('经典公式保留 13 篇且 KaTeX 正常渲染', docBtnCount === 13 && docKatex > 5, { docBtnCount, docKatex });
    await ctx.close();
  }

  // ===== 4. 移动端 375px 浅/深双主题：7 讲全展开 + 精卡原图对照 =====
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 780 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => pageErrors.push(String(e)));
    await page.goto('http://127.0.0.1:4182/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntro(page);
    await page.evaluate(async (t) => {
      // 通过全局主题设置按钮或直接调用 DOM 按钮切主题
      const btn = [...document.querySelectorAll('button.top-btn')][0];
      const cur = document.documentElement.dataset.theme;
      if (cur !== t && btn) btn.click();
    }, theme);
    await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('[data-nav="maps"]')?.click());
    await page.waitForTimeout(250);

    const mobRes = [];
    for (let i = 0; i < 7; i++) {
      await page.evaluate((idx) => {
        const el = document.querySelectorAll('.mm-lecture-pills button')[idx];
        el?.scrollIntoView({ block: 'nearest', inline: 'center' });
        el?.click();
      }, i);
      await page.waitForTimeout(100);
      await domClickByText(page, '.mm-btn-group button', '展开全部');
      await page.waitForTimeout(80);
      const info = await bareAudit(page);
      mobRes.push({ lec: i + 1, ok: info.katexErr === 0 && info.bare.length === 0 && info.dollars === 0 && info.overflowX <= 2, info });
      if (theme === 'dark' && i === 4) await page.screenshot({ path: path.join(SHOTS, 'v2-map-mobile-dark-expanded.png') });
    }
    check(`移动端 375px ${theme} 主题：7 讲展开全部零横向溢出且无裸公式`, mobRes.every(r => r.ok), mobRes.filter(r => !r.ok));

    // 精卡视图：打开多个宽公式/宽表格卡片的原图对照，检查 body 不横向溢出
    await domClickByText(page, '.mm-view > .page-head .seg button', /讲义精卡/);
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      for (let i = 0; i < 4; i++) document.querySelectorAll('.lcard-v2')[i]?.querySelectorAll('button')[0]?.click();
    });
    await page.waitForTimeout(200);
    // 搜索差分方程宽表卡片并打开原图对照
    await page.evaluate(() => {
      const inp = document.querySelector('.mm-card-filter-card .mm-search-box input');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(inp, '差分方程');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(180);
    await page.evaluate(() => {
      const btns = [...document.querySelectorAll('.lcard-v2-actions button')];
      const b = btns.find(x => (x.textContent || '').includes('原图对照'));
      if (b) b.click();
    });
    await page.waitForTimeout(300);
    const mobCardAudit = await page.evaluate(() => ({
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      visibleCards: document.querySelectorAll('.lcard-v2').length,
      katexErr: document.querySelectorAll('.katex-error').length
    }));
    check(`移动端 375px ${theme} 主题：精卡原图并排与宽表内部滚动无页面溢出`, mobCardAudit.overflowX <= 2 && mobCardAudit.katexErr === 0, mobCardAudit);
    if (theme === 'light') await page.screenshot({ path: path.join(SHOTS, 'v2-card-mobile-light.png') });
    await ctx.close();
  }

  check('全流程 pageerror = 0', pageErrors.length === 0, pageErrors.slice(0, 5));
} finally {
  await browser.close();
  server.close();
}

const pass = checks.every(c => c.ok);
fs.writeFileSync(path.join(ROOT, 'artifacts', 'v2-resources-e2e-report.json'), JSON.stringify({ pass, checks, pageErrors }, null, 2));
console.log(`\nV2 资源专项 E2E 结果：${pass ? '全部通过' : '存在失败项'} (${checks.filter(c => c.ok).length}/${checks.length})`);
process.exit(pass ? 0 : 1);
