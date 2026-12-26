/**
 * V4.1 融合内容 + 高清图片查看器专项 E2E（tests/v41-buke-lightbox.mjs）
 * 覆盖：
 *  1) study / kb 全部新增「【期末不挂科】」小节：KaTeX 0 错误、无裸 LaTeX/$；采样看到开悟笔记/insight 与 B 站真实链接
 *  2) 知识手册「知识框架总图」图片块可见、naturalWidth>500，点击打开查看器、Esc 关闭
 *  3) 第 5 讲导图原图：适应宽度不再细条（宽 ≥ 舞台 80%，宽高比=1280/7846）
 *  4) 100% 原图：宽 ≈1280、高>7800、可滚动>3 屏、+ 放大、外层 modal-body 无第二层滚动、0 键复位、Esc 关闭
 *  5) 精卡原图页码修复：第 3 张起开为 3/N，上一页 2/N 分母不变，ArrowRight 回 3/N
 *  6) 真题原卷：第一页适应宽度、100% 宽>3500、适应整页、下一页页码+模式保持、ArrowLeft 回第 1 页、Esc 关闭
 *  7) 375×812 移动端：study/kb/maps/papers 页面与弹窗零横向溢出、工具栏可见
 *  8) 全程 pageerror = 0
 */
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'artifacts', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };
const PORT = 4193;
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${PORT}/`;

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 260) : ''}`);
  if (!ok) process.exitCode = 1;
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const pageErrors = [];

async function closeIntro(page) {
  for (let i = 0; i < 4; i++) {
    const b = page.locator('.intro-actions .btn.primary').first();
    if (await b.count() && await b.isVisible()) { await b.click(); await page.waitForTimeout(150); } else break;
  }
}
async function openView(page, view) {
  await page.evaluate((v) => { location.hash = '#/' + v; }, view);
  await page.waitForTimeout(350);
  await closeIntro(page);
}
async function clickTocText(page, regexSource) {
  const ok = await page.evaluate((src) => {
    const re = new RegExp(src);
    const items = [...document.querySelectorAll('.study-toc .toc-item')];
    const el = items.find(e => re.test(e.textContent || ''));
    if (!el) return false;
    el.click();
    return true;
  }, regexSource);
  await page.waitForTimeout(180);
  return ok;
}
async function bareStats(page) {
  return page.evaluate(() => {
    const view = document.querySelector('.view-section') || document.body;
    const clone = view.cloneNode(true);
    clone.querySelectorAll('.katex, .modal-backdrop, script, style').forEach(e => e.remove());
    const text = (clone.textContent || '').replace(/\s+/g, ' ');
    return {
      katexErr: view.querySelectorAll('.katex-error').length,
      dollar: (text.match(/\$/g) || []).length,
      frac: (text.match(/\\frac|\\sqrt|\^\{|_\{/g) || []).length,
      insight: view.querySelectorAll('.insight-card, .kb-insight').length,
      links: [...view.querySelectorAll('a[href*="search.bilibili.com"]')].map(a => ({ href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') || '' })),
    };
  });
}

try {
  // ================= 桌面端 1366×860 =================
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1200);
  await closeIntro(page);

  // ---------- 1) study / kb 新增节巡检 ----------
  // 取当前 toc 文本，看最后若干新增节
  await openView(page, 'study');
  const studyTocs = await page.locator('.study-toc .toc-item').allInnerTexts();
  const ch1New = studyTocs.filter(t => /^1\.(8|9|10|11)\b/.test(t.trim()));
  check('study 第1章目录含新增 1.8~1.11 四节', ch1New.length === 4, ch1New);
  let studyBare = { katexErr: 0, dollar: 0, frac: 0, insight: 0, links: [] };
  let insightShotDone = false;
  for (const toc of ch1New) {
    const key = toc.trim().split(/\s+/)[0].replace('.', '\\.');
    const clicked = await clickTocText(page, '^\\s*' + key + '\\b');
    if (!clicked) { check('点击 study 新增节 ' + toc, false); continue; }
    await page.waitForTimeout(220);
    const st = await bareStats(page);
    studyBare.katexErr += st.katexErr; studyBare.dollar += st.dollar; studyBare.frac += st.frac;
    studyBare.insight += st.insight; studyBare.links.push(...st.links);
    if (!insightShotDone && st.insight > 0) {
      const card = page.locator('.insight-card').first();
      await card.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(SHOTS, 'v41-study-insight.png') });
      insightShotDone = true;
    }
  }
  check('study 新增 4 节：KaTeX 错误 0、剔除公式后无 $ 与裸 LaTeX', studyBare.katexErr === 0 && studyBare.dollar === 0 && studyBare.frac === 0, { katexErr: studyBare.katexErr, dollar: studyBare.dollar, frac: studyBare.frac });
  check('study 新增节出现开悟笔记 insight-card（4 节均有）', studyBare.insight >= 4, { insight: studyBare.insight });
  check('study 新增节含真实可点击 B 站链接（target=_blank + rel noopener）', studyBare.links.length > 0 && studyBare.links.every(l => l.target === '_blank' && l.rel.includes('noopener') && l.href.startsWith('https://search.bilibili.com/')), { n: studyBare.links.length, first: studyBare.links[0] });

  // KB 第1章新增 1.15~1.19
  await openView(page, 'kb');
  const kbTocs = await page.locator('.study-toc .toc-item').allInnerTexts();
  const kbNew = kbTocs.filter(t => /1\.1[5-9]/.test(t));
  check('kb 第1章目录含新增 1.15~1.19 五节（均带【期末不挂科】）', kbNew.length === 5 && kbNew.every(t => t.includes('【期末不挂科】')), kbNew.map(t => t.slice(0, 26)));
  let kbAgg = { katexErr: 0, dollar: 0, frac: 0, insight: 0, links: [] };
  for (const toc of kbNew) {
    const key = (toc.match(/1\.1[5-9]/) || [''])[0].replace('.', '\\.');
    const okc = await clickTocText(page, key);
    if (!okc) { check('点击 kb 新增节 ' + toc, false); continue; }
    await page.waitForTimeout(220);
    const st = await bareStats(page);
    kbAgg.katexErr += st.katexErr; kbAgg.dollar += st.dollar; kbAgg.frac += st.frac; kbAgg.insight += st.insight; kbAgg.links.push(...st.links);
  }
  check('kb 新增 5 节：KaTeX 错误 0、无 $ 与裸 LaTeX、含 insight 块与 B 站链接', kbAgg.katexErr === 0 && kbAgg.dollar === 0 && kbAgg.frac === 0 && kbAgg.insight >= 4 && kbAgg.links.length > 0 && kbAgg.links.every(l => l.target === '_blank' && l.rel.includes('noopener')), { katexErr: kbAgg.katexErr, dollar: kbAgg.dollar, frac: kbAgg.frac, insight: kbAgg.insight, links: kbAgg.links.length });

  // ---------- 2) KB 知识框架图片块 + 点击打开查看器 + Esc ----------
  await clickTocText(page, '1\\.15');
  await page.waitForTimeout(300);
  const kbImgInfo = await page.evaluate(() => {
    const img = document.querySelector('.kb-figure img');
    if (!img) return null;
    return { nw: img.naturalWidth, nh: img.naturalHeight, src: img.getAttribute('src'), hasBtn: !!document.querySelector('.kb-figure-btn') };
  });
  check('kb 1.15 知识框架图块已加载（naturalWidth>500）', !!kbImgInfo && kbImgInfo.nw > 500 && kbImgInfo.hasBtn, kbImgInfo);
  await page.locator('.kb-figure-btn').first().click();
  await page.waitForSelector('.iv-stage img', { timeout: 5000 });
  await page.waitForTimeout(500);
  check('点击知识框架图弹出高清查看器（.iv-stage img 存在）', await page.locator('.iv-stage img').count() === 1);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('Esc 关闭查看器', await page.locator('.modal-card').count() === 0);

  // ---------- 3~4) 第 5 讲导图原图 ----------
  await openView(page, 'maps');
  await page.waitForTimeout(500);
  const pill5 = page.locator('.mm-lecture-pills button').filter({ hasText: '多元函数积分学' }).first();
  if (await pill5.count()) await pill5.click();
  else await page.locator('.mm-lecture-pills button').nth(4).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /教材导图原图全图|整图参考/ }).first().click();
  await page.waitForSelector('.iv-stage img', { timeout: 6000 });
  await page.waitForFunction(() => { const im = document.querySelector('.iv-stage img'); return im && im.naturalWidth > 0; }, { timeout: 10000 });
  await page.waitForTimeout(400);

  let m = await page.evaluate(() => {
    const st = document.querySelector('.iv-stage'); const im = st.querySelector('img');
    const r = im.getBoundingClientRect();
    return { sw: st.clientWidth, sh: st.clientHeight, w: r.width, h: r.height, nw: im.naturalWidth, nh: im.naturalHeight, scrollH: st.scrollHeight, pct: document.querySelector('[data-testid="iv-pct"]').textContent };
  });
  check('第5讲导图适应宽度：图宽 ≥ 舞台 80%（不再是细条）', m.w >= m.sw * 0.8, m);
  check('第5讲导图适应宽度：宽高比保持原图比例（误差<1%）', Math.abs(m.w / m.h - m.nw / m.nh) < 0.01 * (m.nw / m.nh) + 1e-3, { ratio: m.w / m.h, orig: m.nw / m.nh });
  await page.screenshot({ path: path.join(SHOTS, 'v41-map5-fitwidth.png') });

  // 100%
  await page.locator('.iv-toolbar button').filter({ hasText: '100%' }).first().click();
  await page.waitForTimeout(500);
  m = await page.evaluate(() => {
    const st = document.querySelector('.iv-stage'); const im = st.querySelector('img');
    const r = im.getBoundingClientRect();
    const mb = document.querySelector('.modal-body');
    return { sw: st.clientWidth, sh: st.clientHeight, w: r.width, h: r.height, scrollH: st.scrollHeight, bodyScroll: mb.scrollHeight, bodyClient: mb.clientHeight, pct: document.querySelector('[data-testid="iv-pct"]').textContent };
  });
  check('点 100%：图宽 ≈1280px 原图宽度、高 >7800px', m.w >= 1270 && m.w <= 1290 && m.h > 7800, { w: m.w, h: m.h });
  check('100% 时长图可滚动 >3 屏', m.scrollH > m.sh * 3, { scrollH: m.scrollH, sh: m.sh });
  check('外层 modal-body 无第二层滚动（scrollHeight<=clientHeight+2）', m.bodyScroll <= m.bodyClient + 2, { bodyScroll: m.bodyScroll, bodyClient: m.bodyClient });
  // 局部截图（滚动一段后）
  await page.evaluate(() => { document.querySelector('.iv-stage').scrollTop = 4000; });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, 'v41-map5-100pct.png') });
  // + 放大一次
  const wBefore = m.w;
  await page.locator('.iv-toolbar button[aria-label="放大"]').click();
  await page.waitForTimeout(350);
  const wAfterPlus = await page.evaluate(() => document.querySelector('.iv-stage img').getBoundingClientRect().width);
  check('点 + 后图片宽度继续增大', wAfterPlus > wBefore, { before: wBefore, after: wAfterPlus });
  // 0 键恢复适应宽度
  await page.keyboard.press('0');
  await page.waitForTimeout(400);
  m = await page.evaluate(() => { const st = document.querySelector('.iv-stage'); const im = st.querySelector('img'); const r = im.getBoundingClientRect(); return { sw: st.clientWidth, w: r.width }; });
  check('按 0 键恢复适应宽度（≥ 舞台 80%）', m.w >= m.sw * 0.8, m);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('导图查看器 Esc 关闭', await page.locator('.modal-card').count() === 0);

  // ---------- 5) 精卡原图页码修复 ----------
  await page.locator('.mm-view .seg button').filter({ hasText: '讲义精卡' }).first().click();
  await page.waitForTimeout(500);
  const cardCount = await page.locator('.lcard-v2').count();
  check('精卡列表渲染 42 张（全部范围）', cardCount === 42, { cardCount });
  const thirdBtn = page.locator('.lcard-v2').nth(2).locator('.lcard-v2-actions button').filter({ hasText: '放大' }).first();
  await thirdBtn.click();
  await page.waitForSelector('.iv-stage img', { timeout: 5000 });
  await page.waitForTimeout(600);
  const pageText = async () => (await page.locator('[data-testid="iv-page"]').count()) ? (await page.locator('[data-testid="iv-page"]').innerText()).trim() : '';
  let pt = await pageText();
  check('第3张精卡打开页码显示 3 / 42', /^3\s*\/\s*42$/.test(pt), pt);
  await page.locator('.iv-toolbar button').filter({ hasText: '上一页' }).click();
  await page.waitForTimeout(350);
  pt = await pageText();
  check('上一页 → 页码 2 / 42（分母不再变成 41）', /^2\s*\/\s*42$/.test(pt), pt);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(350);
  pt = await pageText();
  check('ArrowRight → 回到 3 / 42', /^3\s*\/\s*42$/.test(pt), pt);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);

  // ---------- 6) 真题原卷 ----------
  await openView(page, 'papers');
  await page.waitForTimeout(500);
  await page.locator('.paper-page-card').first().click();
  await page.waitForSelector('.iv-stage img', { timeout: 6000 });
  await page.waitForFunction(() => { const im = document.querySelector('.iv-stage img'); return im && im.naturalWidth > 0; }, { timeout: 10000 });
  await page.waitForTimeout(400);
  let p = await page.evaluate(() => { const st = document.querySelector('.iv-stage'); const im = st.querySelector('img'); const r = im.getBoundingClientRect(); return { sw: st.clientWidth, sh: st.clientHeight, w: r.width, h: r.height, nw: im.naturalWidth, nh: im.naturalHeight }; });
  check('原卷第1页适应宽度：图宽 ≥ 舞台 80%', p.w >= p.sw * 0.8, p);
  await page.locator('.iv-toolbar button').filter({ hasText: '100%' }).first().click();
  await page.waitForTimeout(450);
  let p2 = await page.evaluate(() => { const im = document.querySelector('.iv-stage img'); const r = im.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  check('原卷 100%：图宽 >3500px（原图约 3969px）', p2.w > 3500, p2);
  await page.locator('.iv-toolbar button').filter({ hasText: '适应整页' }).click();
  await page.waitForTimeout(450);
  let p3 = await page.evaluate(() => { const st = document.querySelector('.iv-stage'); const im = st.querySelector('img'); const r = im.getBoundingClientRect(); return { sh: st.clientHeight, w: r.width, h: r.height, nw: im.naturalWidth, nh: im.naturalHeight }; });
  check('适应整页：显示高度 ≤ 舞台高度且纵横比误差 <1%', p3.h <= p3.sh - 4 && Math.abs(p3.w / p3.h - p3.nw / p3.nh) / (p3.nw / p3.nh) < 0.01, p3);
  await page.screenshot({ path: path.join(SHOTS, 'v41-paper-fitpage.png') });
  pt = await pageText();
  const mPage = /^1\s*\/\s*(\d+)$/.exec(pt);
  check('原卷页码从 1 / N 开始（N 为该卷实际页数）', !!mPage && Number(mPage[1]) >= 2, pt);
  const N = mPage ? mPage[1] : '0';
  await page.locator('.iv-toolbar button').filter({ hasText: '下一页' }).click();
  await page.waitForTimeout(500);
  pt = await pageText();
  const modeAfterNext = await page.evaluate(() => [...document.querySelectorAll('.iv-toolbar .btn.primary')].some(b => b.textContent.includes('适应整页')));
  check('下一页 → 2 / N 且保持适应整页模式', new RegExp('^2\\s*/\\s*' + N + '$').test(pt) && modeAfterNext, { pt, modeAfterNext });
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(400);
  pt = await pageText();
  check('ArrowLeft → 回到 1 / N', new RegExp('^1\\s*/\\s*' + N + '$').test(pt), pt);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  check('原卷查看器 Esc 关闭', await page.locator('.modal-card').count() === 0);
  await ctx.close();

  // ================= 移动端 375×812 =================
  const mctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const mpage = await mctx.newPage();
  mpage.on('pageerror', (e) => pageErrors.push('[mobile] ' + String(e)));
  await mpage.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await mpage.waitForTimeout(1200);
  await closeIntro(mpage);
  const overflowX = async () => mpage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

  // 移动端：新增 study 节
  await openView(mpage, 'study');
  await clickTocText(mpage, '^\\s*1\\.8\\b');
  await mpage.waitForTimeout(300);
  check('移动端 study 1.8 无横向溢出', (await overflowX()) <= 2, await overflowX());

  // 移动端：kb 新增节
  await openView(mpage, 'kb');
  await clickTocText(mpage, '1\\.15');
  await mpage.waitForTimeout(300);
  check('移动端 kb 1.15 无横向溢出', (await overflowX()) <= 2, await overflowX());

  // 移动端：maps 第5讲原图弹窗
  await openView(mpage, 'maps');
  await mpage.waitForTimeout(500);
  await mpage.evaluate(() => {
    const pills = [...document.querySelectorAll('.mm-lecture-pills button')];
    const p = pills.find(b => /多元函数积分学/.test(b.textContent || '')) || pills[4];
    if (p) p.click();
  });
  await mpage.waitForTimeout(350);
  await mpage.evaluate(() => {
    const btns = [...document.querySelectorAll('.mm-toolbar-card button, .mm-detail-actions button')];
    const b = btns.find(x => /教材导图原图全图|整图参考/.test(x.textContent || ''));
    if (b) b.click();
  });
  await mpage.waitForSelector('.iv-stage img', { timeout: 6000 });
  await mpage.waitForTimeout(600);
  let tk = await mpage.evaluate(() => {
    const tb = document.querySelector('.iv-toolbar'); const r = tb.getBoundingClientRect();
    const btns = [...tb.querySelectorAll('button')].filter(b => /适应宽度|适应整页|100%|上一页|下一页|−|\+/.test(b.textContent || '')).map(b => { const br = b.getBoundingClientRect(); return br.width > 0 && br.right <= window.innerWidth + 1 && br.left >= -1; });
    return { docOverflow: document.documentElement.scrollWidth - window.innerWidth, tbRight: r.right, vw: window.innerWidth, allBtnsIn: btns.length > 0 && btns.every(Boolean), btnCount: btns.length };
  });
  check('移动端导图弹窗：页面零横向溢出、工具栏按钮都在视口内', tk.docOverflow <= 2 && tk.tbRight <= tk.vw + 1 && tk.allBtnsIn, tk);
  await mpage.keyboard.press('Escape');
  await mpage.waitForTimeout(250);

  // 移动端：papers 原图弹窗
  await openView(mpage, 'papers');
  await mpage.waitForTimeout(500);
  await mpage.evaluate(() => { const c = document.querySelector('.paper-page-card'); if (c) c.click(); });
  await mpage.waitForSelector('.iv-stage img', { timeout: 6000 });
  await mpage.waitForTimeout(600);
  tk = await mpage.evaluate(() => {
    const tb = document.querySelector('.iv-toolbar');
    const btns = [...tb.querySelectorAll('button')].map(b => { const br = b.getBoundingClientRect(); return br.width > 0 && br.right <= window.innerWidth + 1 && br.left >= -1; });
    return { docOverflow: document.documentElement.scrollWidth - window.innerWidth, allBtnsIn: btns.length > 0 && btns.every(Boolean), btnCount: btns.length };
  });
  check('移动端原卷弹窗：页面零横向溢出、工具栏按钮都在视口内', tk.docOverflow <= 2 && tk.allBtnsIn, tk);
  await mpage.keyboard.press('Escape');
  await mpage.waitForTimeout(200);
  await mctx.close();

  // ---------- 8) pageerror ----------
  check('全程 pageerror = 0', pageErrors.length === 0, pageErrors.slice(0, 3));
} catch (e) {
  console.log('[FAIL] 测试异常：', e && e.message ? e.message : e);
  if (pageErrors.length) console.log('pageErrors:', pageErrors.slice(0, 5));
  results.push({ name: '异常中断', ok: false });
  process.exitCode = 1;
} finally {
  const failed = results.filter(r => !r.ok);
  console.log(`\nV4.1 融合内容 + 图片查看器专项 E2E：${failed.length ? '存在失败' : '全部通过'} (${results.length - failed.length}/${results.length})`);
  await browser.close();
  server.close();
}
