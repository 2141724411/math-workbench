// V5.0 专项 E2E：4 入口导航 / 3 次点击可达 / 旧路由兼容 / 流程图缩放 / 三级提示 / 分析数据 / 推导 / 视频 / 公式符号
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((req, res) => { const u = decodeURIComponent((req.url || '/').split('?')[0]); const p = path.join(DIST, u === '/' ? 'index.html' : u); if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail === undefined ? '' : ' :: ' + JSON.stringify(detail).slice(0, 160)}`); };
const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  if (await page.locator('.intro-actions .btn.primary').count()) await page.locator('.intro-actions .btn.primary').first().click();
  await page.waitForTimeout(400);

  // 1) v4.5 桌面回归经典分组侧栏（原 V5 四 hub 规则按用户要求替换）
  const hubs = await page.locator('.sidebar .nav-group-title').allInnerTexts();
  check('桌面侧栏为经典分组（含学习空间/训练/系统）', ['学习空间','训练','系统'].every(g => hubs.map(s=>s.trim()).includes(g)), hubs);
  const tabs = await page.locator('.sidebar .nav-item .nav-label').allInnerTexts();
  check('经典侧栏直达公式速查与视频讲解', tabs.map(s=>s.trim()).includes('公式速查') && tabs.map(s=>s.trim()).includes('视频讲解'), tabs);

  // 2) 首页去杂：学习路径已移除，状态行合并为一条
  check('首页已移除学习路径，状态行合并为一条', await page.locator('.v5-path-step').count() === 0 && await page.locator('.study-status-line').count() === 1, {
    pathSteps: await page.locator('.v5-path-step').count(),
    statusLine: await page.locator('.study-status-line').count()
  });

  // 3) 3 次点击可达：学习 → 公式 → 公式页
  await page.locator('.sidebar .nav-item[data-nav="formula"]').first().click();
  await page.waitForTimeout(600);
  check('经典侧栏 1 次点击直达公式速查', await page.evaluate(() => window.__v4Route?.view === 'formula'));
  // 4) 旧 hash 兼容
  for (const [hash, view] of [['#/kb', 'kb'], ['#/bank', 'bank'], ['#/collection', 'collection'], ['#/about', 'about']]) {
    await page.goto(`http://127.0.0.1:${port}/${hash}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 20000 });
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => window.__v4Route?.view);
    check(`旧路由 ${hash} 仍可打开（映射到 ${view}）`, r === view, r);
  }

  // 5) 三级提示逐级解锁、未请求不泄露
  await page.evaluate(() => { location.hash = '#/bank'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
  await page.waitForSelector('.q-card');
  const card = page.locator('.q-card').first();
  const before = await card.evaluate(el => ({ boxes: el.querySelectorAll('.hint-box').length, ans: !!el.querySelector('.q-ans'), btns: el.querySelectorAll('.q-hints button').length }));
  check('题目默认不显示提示与答案', before.boxes === 0 && !before.ans && before.btns === 3, before);
  await card.locator('.q-hints button').nth(0).click(); await page.waitForTimeout(120);
  const l1 = await card.evaluate(el => ({ boxes: el.querySelectorAll('.hint-box').length, ans: !!el.querySelector('.q-ans') }));
  check('点「思路提示」只展开第 1 级，不泄露答案', l1.boxes === 1 && !l1.ans, l1);
  await card.locator('.q-hints button').nth(1).click(); await page.waitForTimeout(120);
  const l2 = await card.evaluate(el => ({ boxes: el.querySelectorAll('.hint-box').length, ans: !!el.querySelector('.q-ans') }));
  check('点「关键步骤」展开第 2 级，仍不显示答案', l2.boxes === 2 && !l2.ans, l2);
  await card.locator('.q-hints button').nth(2).click(); await page.waitForTimeout(150);
  check('点「完整解答」才显示答案', await card.locator('.q-ans').count() === 1);

  // 6) 作答后：分析页出现真实数据（柱状图/掌握度）
  await page.locator('.q-card').first().locator('.q-opt').first().click();
  await page.waitForTimeout(400);
  await page.evaluate(() => { location.hash = '#/analysis'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'analysis', null, { timeout: 8000 });
  await page.waitForTimeout(700);
  const analysis = await page.evaluate(() => ({ bars: document.querySelectorAll('.chart-bar-col').length, hasWeak: /最该补的 3 个知识点/.test(document.body.innerText), heat: document.querySelectorAll('.heat-item').length }));
  check('作答后分析页渲染近 7 天柱状图与掌握度', analysis.bars === 7 && analysis.heat >= 1, analysis);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  const afterReload = await page.evaluate(() => document.querySelectorAll('.chart-bar-col').length);
  check('刷新后分析数据仍在（IndexedDB 持久化）', afterReload === 7, afterReload);

  // 7) 推荐理由
  await page.evaluate(() => { location.hash = '#/recommend'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'recommend', null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const rec = await page.evaluate(() => ({ n: document.querySelectorAll('.rec-reason').length, txt: (document.querySelector('.rec-reason')?.textContent || '').trim().slice(0, 60) }));
  check('推荐练习每条都带推荐理由', rec.n >= 1 && /WEAK_KP|OVERDUE|NEW_KP/.test(rec.txt), rec);

  // 8) 流程图可缩放（PanZoom）
  await page.evaluate(() => { location.hash = '#/tree'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'tree', null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const pz = await page.evaluate(() => { const r = document.querySelector('[data-panzone]'); const vp = r?.querySelector('.pz-viewport'); return { found: !!r, ta: vp ? getComputedStyle(vp).touchAction : '', pct: r?.querySelector('[data-testid="pz-pct"]')?.textContent }; });
  check('决策树接入缩放容器且不劫持纵向滚动（touch-action: pan-y）', pz.found && pz.ta === 'pan-y' && pz.pct === '100%', pz);
  await page.locator('.pz-btn[aria-label="放大"]').first().click(); await page.waitForTimeout(150);
  const zoomPct = await page.locator('[data-testid="pz-pct"]').first().innerText();
  await page.locator('.pz-btn[aria-label="复位"]').first().click(); await page.waitForTimeout(150);
  const resetPct = await page.locator('[data-testid="pz-pct"]').first().innerText();
  check('流程图可放大并一键复位（125% → 100%）', zoomPct === '125%' && resetPct === '100%', { zoomPct, resetPct });

  // 9) 公式基础说明折叠 + 视频视图
  await page.evaluate(() => { location.hash = '#/formula'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'formula', null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const sym = await page.evaluate(() => ({ toggles: document.querySelectorAll('.sym-toggle').length, open: document.querySelectorAll('.sym-panel.open').length }));
  check('公式带「展开基础说明」且默认折叠', sym.toggles >= 1 && sym.open === 0, sym);
  await page.locator('.sym-toggle').first().click(); await page.waitForTimeout(200);
  const symOpen = await page.locator('.sym-panel.open').count();
  check('点击后符号说明展开（含读法与含义）', symOpen === 1 && /读作/.test(await page.locator('.sym-panel.open').first().innerText()), symOpen);

  await page.evaluate(() => { location.hash = '#/videos'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'videos', null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const video = await page.evaluate(() => ({ rows: document.querySelectorAll('.video-row').length, blank: document.querySelectorAll('a[target="_blank"][rel*="noopener"]').length }));
  check('视频讲解页从配置读取条目且新窗口打开', video.rows >= 1 && video.blank >= 1, video);

  // 10) 交互推导步进
  await page.evaluate(() => { location.hash = '#/kb'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 8000 });
  await page.waitForTimeout(800);
  const derivCount = await page.locator('[data-derivation]').count();
  check('知识库章节挂载交互式推导', derivCount >= 1, derivCount);
  if (derivCount) {
    await page.locator('[data-derivation] button').filter({ hasText: '下一步' }).first().click();
    await page.waitForTimeout(150);
    check('推导可点下一步并高亮当前步', /2 \/ \d/.test(await page.locator('.deriv-progress').first().innerText()));
  }
  check('全部场景 pageerror = 0', errs.length === 0, errs);
} catch (e) { check('E2E 执行完成', false, String(e?.message || e)); }
finally { await browser.close(); srv.close(); }
const passed = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'artifacts/v5-e2e-report.json'), JSON.stringify({ passed, total: results.length, results }, null, 2));
console.log(`\nV5 专项 E2E：${passed === results.length ? '全部通过' : '存在失败项'} (${passed}/${results.length})`);
process.exit(passed === results.length ? 0 : 1);
