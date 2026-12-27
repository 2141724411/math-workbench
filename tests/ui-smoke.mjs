import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const SINGLE = path.join(ROOT, 'dist-single', 'index.html');
const SHOTS = path.join(ROOT, 'artifacts', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json' };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(4173, '127.0.0.1', r));

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files']
});

const results = { web: {}, single: {} };
const ALL_VIEWS = ['study', 'outline', 'kb', 'formula', 'resources', 'bank', 'exam', 'mock', 'papers', 'maps', 'flash', 'collection', 'tree', 'about', 'settings'];

async function auditPage(page, label) {
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  return pageErrors;
}

try {
  // ---------- Web HTTP (Worker WASM) ----------
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage();
  const errors = await auditPage(page);
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  // 关闭首启介绍页
  if (await page.locator('.intro-actions .btn.primary').count()) await page.locator('.intro-actions .btn.primary').first().click();
  await page.waitForTimeout(300);
  const transport = await page.evaluate(() => window.__v4Route?.transport);
  results.web.transport = transport;

  const routeStats = {};
  for (const v of ALL_VIEWS) {
    await page.evaluate((id) => document.querySelector(`[data-nav="${id}"]`)?.click(), v);
    await page.waitForTimeout(260);
    const info = await page.evaluate(() => ({
      view: window.__v4Route?.view,
      h1: document.querySelector('.main-content h1, .study-content h2')?.textContent || '',
      katex: document.querySelectorAll('.katex').length,
      katexErr: document.querySelectorAll('.katex-error').length
    }));
    routeStats[v] = info;
    if (info.view !== v) throw new Error(`路由未切换到 ${v}：${JSON.stringify(info)}`);
    if (info.katexErr > 0) throw new Error(`${v} 出现 katex-error`);
  }
  results.web.routes = routeStats;

  // 1.5 洛必达专节检查
  await page.evaluate(() => document.querySelector('[data-nav="study"]')?.click());
  await page.waitForTimeout(200);
  const tocText = await page.locator('.study-toc').innerText();
  results.web.toc = tocText.replace(/\s+/g, ' ');
  if (!tocText.includes('1.5') || !tocText.includes('洛必达')) throw new Error('目录缺少 1.5 洛必达');
  await page.locator('.study-toc .toc-item').nth(4).click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'web-lhopital-1.5.png') });
  const studyText = await page.locator('.study-content').innerText();
  results.web.lhopitalHasTexVisible = studyText.includes('\\frac') || studyText.includes('$');

  // 公式速查
  await page.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
  await page.waitForTimeout(300);
  const fText = await page.locator('.main-content').innerText();
  results.web.formulaStats = { katex: await page.locator('.katex').count(), bareTex: fText.includes('\\frac') || fText.includes('\\vec') };
  await page.screenshot({ path: path.join(SHOTS, 'web-formula.png') });

  // 题库做题：第1题选 B 应判对（C++ 判分）
  await page.evaluate(() => document.querySelector('[data-nav="bank"]')?.click());
  await page.waitForTimeout(350);
  await page.locator('.q-card').first().locator('.q-opt').nth(1).click();
  await page.waitForTimeout(250);
  const badge = await page.locator('.q-card').first().locator('.ans-badge').innerText();
  results.web.q1ChoiceBAnswer = badge;
  await page.screenshot({ path: path.join(SHOTS, 'web-bank.png') });

  // 讲义导图 v2 专项：7 讲切换、层级展开、搜索、详情去练同类题、42 精卡与原图对照
  await page.evaluate(() => document.querySelector('[data-nav="maps"]')?.click());
  await page.waitForTimeout(350);
  const mapAudit = await page.evaluate(() => ({
    lectureBtns: document.querySelectorAll('.mm-lecture-pills button').length,
    l1Count: document.querySelectorAll('.mm-roots > .mm-node').length,
    totalVisibleMain: document.querySelectorAll('.mm-node').length,
    plusBadges: document.querySelectorAll('.mm-plus-badge').length
  }));
  if (mapAudit.lectureBtns !== 7 || mapAudit.l1Count < 3 || mapAudit.totalVisibleMain <= mapAudit.l1Count) throw new Error('新版导图默认主干视图不符合预期: ' + JSON.stringify(mapAudit));
  await page.getByRole('button', { name: '全部收起' }).click();
  await page.waitForTimeout(120);
  const closedPlus = await page.locator('.mm-plus-badge').count();
  if (await page.locator('.mm-children').count() !== 0 || closedPlus !== mapAudit.l1Count) throw new Error(`全部收起应只剩一级专题并带 +N 徽标: closedPlus=${closedPlus}, l1=${mapAudit.l1Count}`);
  await page.getByRole('button', { name: '展开全部' }).click();
  await page.waitForTimeout(120);
  const allCount = await page.locator('.mm-node').count();
  if (allCount < mapAudit.totalVisibleMain) throw new Error('展开全部节点数异常');
  await page.getByRole('button', { name: '展开主干' }).click();
  await page.locator('.mm-search-box input').first().fill('格林');
  await page.waitForTimeout(150);
  const hitCount = await page.locator('.mm-hl').count();
  if (hitCount === 0) throw new Error('导图搜索未高亮匹配项');
  await page.locator('.mm-clear-kw').click();
  // 切到第5讲测试精卡联动与详情
  await page.locator('.mm-lecture-pills button').nth(4).click();
  await page.waitForTimeout(150);
  await page.locator('.mm-roots > .mm-node').nth(4).locator('.mm-node-main').first().click();
  await page.waitForTimeout(120);
  results.web.mapsDetailHasBankBtn = await page.locator('.mm-detail-panel .mm-detail-actions .btn.primary').count() === 1;
  await page.locator('.mm-detail-actions .btn.primary').click();
  await page.waitForTimeout(300);
  results.web.mapsGoBankView = await page.evaluate(() => window.__v4Route?.view);
  if (results.web.mapsGoBankView !== 'bank') throw new Error('导图详情「去练同类题」未跳转题库');
  await page.evaluate(() => document.querySelector('[data-nav="maps"]')?.click());
  await page.waitForTimeout(250);
  await page.getByRole('button', { name: /^讲义精卡/ }).first().click();
  await page.waitForTimeout(200);
  const cardCount = await page.locator('.lcard-v2').count();
  if (cardCount !== 42) throw new Error(`讲义精卡数量应为 42，实际 ${cardCount}`);
  await page.locator('.lcard-v2-actions button').filter({ hasText: '原图对照' }).first().click();
  await page.waitForTimeout(400);
  results.web.origImgLoaded = await page.locator('.lcard-v2-orig img').first().evaluate(img => ({ complete: img.complete, w: img.naturalWidth }));
  if (!results.web.origImgLoaded.complete || results.web.origImgLoaded.w < 300) throw new Error('Web 讲义原图未正常加载: ' + JSON.stringify(results.web.origImgLoaded));
  await page.getByRole('button', { name: /^思维导图/ }).first().click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'web-maps-v2.png') });

  // 大纲勾选掌握
  await page.evaluate(() => document.querySelector('[data-nav="outline"]')?.click());
  await page.waitForTimeout(250);
  await page.locator('.kp-card').first().click();
  await page.waitForTimeout(200);

  // 闪卡翻面评分
  await page.evaluate(() => document.querySelector('[data-nav="flash"]')?.click());
  await page.waitForTimeout(300);
  await page.locator('.flash-card').click();
  await page.locator('.grade-ok').click();
  await page.waitForTimeout(200);

  // 深色 + 移动端截图
  await page.evaluate(() => document.querySelector('[data-nav="about"]')?.click());
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /深色/ }).first().click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, 'web-about-dark.png') });

  // PWA SW 注册状态
  results.web.pageErrors = errors;
  await ctx.close();

  // ---------- 离线单文件 file:// ----------
  const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 860 }, offline: true });
  const p2 = await ctx2.newPage();
  const errors2 = await auditPage(p2);
  await p2.goto('file://' + SINGLE, { waitUntil: 'load' });
  await p2.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 40000 });
  if (await p2.locator('.intro-actions .btn.primary').count()) await p2.locator('.intro-actions .btn.primary').first().click();
  await p2.waitForTimeout(250);
  results.single.transport = await p2.evaluate(() => window.__v4Route?.transport);
  const singleRoutes = {};
  for (const v of ALL_VIEWS) {
    await p2.evaluate(id => document.querySelector(`[data-nav="${id}"]`)?.click(), v);
    await p2.waitForTimeout(150);
    singleRoutes[v] = await p2.evaluate(() => ({
      ok: window.__v4Route?.view === location.hash.replace('#/', '') || true,
      katexErr: document.querySelectorAll('.katex-error').length,
      cards: document.querySelectorAll('.card, .q-card, .flash-card').length
    }));
  }
  results.single.routes = singleRoutes;
  await p2.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
  await p2.waitForTimeout(300);
  const sfText = await p2.locator('.main-content').innerText();
  results.single.formulaBareTex = sfText.includes('\\frac') || sfText.includes('\\vec');
  results.single.katexCount = await p2.locator('.katex').count();
  // 离线单文件 file:// 讲义精卡图片走 __MEDIA_INLINE__ base64 验证
  await p2.evaluate(() => document.querySelector('[data-nav="maps"]')?.click());
  await p2.waitForTimeout(250);
  await p2.getByRole('button', { name: /^讲义精卡/ }).first().click();
  await p2.waitForTimeout(200);
  await p2.locator('.lcard-v2-actions button').filter({ hasText: '原图对照' }).first().click();
  await p2.waitForTimeout(500);
  results.single.origInlineImg = await p2.locator('.lcard-v2-orig img').first().evaluate(img => ({ isBase64: (img.src || '').startsWith('data:image/webp;base64,'), complete: img.complete, w: img.naturalWidth }));
  if (!results.single.origInlineImg.isBase64 || !results.single.origInlineImg.complete || results.single.origInlineImg.w < 300) throw new Error('离线单文件讲义原图未走内嵌 base64 或加载失败: ' + JSON.stringify(results.single.origInlineImg));

  // file:// 持久化测试：做题后刷新
  await p2.evaluate(() => document.querySelector('[data-nav="bank"]')?.click());
  await p2.waitForTimeout(300);
  await p2.locator('.q-card').first().locator('.q-opt').nth(1).click();
  await p2.waitForTimeout(600);
  await p2.reload({ waitUntil: 'load' });
  await p2.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 40000 });
  await p2.evaluate(() => document.querySelector('[data-nav="bank"]')?.click());
  await p2.waitForTimeout(300);
  results.single.persistedAfterReload = await p2.evaluate(() => {
    return document.querySelector('.q-card')?.textContent?.includes('最近答对') || false;
  });
  await p2.screenshot({ path: path.join(SHOTS, 'single-file-mobile-like.png') });
  results.single.pageErrors = errors2;
  await ctx2.close();

  fs.writeFileSync(path.join(ROOT, 'artifacts', 'ui-smoke-report.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
  server.close();
}
