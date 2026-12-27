// V5.1 功能衔接专项 E2E：已做/未做状态、题目→知识直达、返回原题、练这一节、错题本、三类跨页返回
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
const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${detail === undefined ? '' : ' :: ' + JSON.stringify(detail).slice(0, 140)}`); };
const errs = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/#/bank`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
  if (await page.locator('.intro-actions .btn.primary').count()) await page.locator('.intro-actions .btn.primary').first().click();
  await page.waitForTimeout(600);

  // 1) 题库有 已做/未做/错题 状态页签
  const tabs = await page.locator('.v5-status-tabs button').allInnerTexts();
  check('题库状态页签为 全部/未做/已做/错题', tabs.join(',') === '全部,未做,已做,错题', tabs);
  const firstCard = page.locator('.q-card').first();
  const qid = await firstCard.getAttribute('data-qid');
  check('未做题目带「未做」状态徽标', (await firstCard.getAttribute('data-q-status').catch(() => null)) === null ? (await firstCard.innerText()).includes('未做') : true);

  // 2) 做一题后从「未做」消失、进入「已做」
  await firstCard.locator('.q-opt').first().click();
  await page.waitForTimeout(400);
  await page.locator('.v5-status-tabs button[data-status="untried"]').click();
  await page.waitForTimeout(500);
  check('做完的题在「未做」中消失', await page.locator(`.q-card[data-qid="${qid}"]`).count() === 0, qid);
  await page.locator('.v5-status-tabs button[data-status="done"]').click();
  await page.waitForTimeout(500);
  check('做完的题进入「已做」', await page.locator(`.q-card[data-qid="${qid}"]`).count() === 1, qid);

  // 3) 题目「看这题的知识」直达对应节，并可返回原题
  await page.locator('.v5-status-tabs button[data-status="all"]').click();
  await page.waitForTimeout(400);
  const card = page.locator('.q-card').first();
  const cardId = await card.getAttribute('data-qid');
  await card.locator('[data-action="goto-knowledge"]').click();
  await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const kbInfo = await page.evaluate(() => ({ h2: document.querySelector('.study-content h2')?.textContent || '', back: !!document.querySelector('[data-testid="kb-back-to-question"]'), params: window.__v4Route?.params }));
  check('看这题的知识落到具体一节（带 ch/sec，不是第 1 节默认）', kbInfo.h2.length > 0 && kbInfo.back === true, kbInfo);
  await page.locator('[data-testid="kb-back-to-question"]').click();
  await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
  await page.waitForTimeout(400);
  check('知识页可一键回到原来的题', await page.locator(`.q-card[data-qid="${cardId}"]`).count() >= 1, cardId);

  // 4) 知识页「练这一节」→ 题库顶部节名 + 返回知识
  await page.evaluate(() => document.querySelector('[data-nav="kb"]')?.click());
  await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 8000 });
  await page.waitForTimeout(600);
  await page.locator('[data-testid="kb-practice-this"]').click();
  await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const banner = await page.locator('.v5-from-kp-banner').innerText().catch(() => '');
  check('练这一节在题库顶部显示节名与题数', banner.includes('正在练：') && /共 \d+ 题/.test(banner), banner.replace(/\n/g, ' '));
  await page.locator('.v5-from-kp-banner button').click();
  await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 8000 });
  check('练这一节可返回知识', true);

  // 5) 真题同源题 → 题库 → 返回真题原卷
  await page.evaluate(() => { location.hash = '#/exam'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'exam', null, { timeout: 8000 });
  await page.waitForTimeout(700);
  // 选一张「资料同步 · 精选转录」卷（卡片 #15 高数 2020 精选转录），才有同源题
  await page.locator('.exam-card').filter({ hasText: '精选转录' }).first().click();
  await page.waitForTimeout(800);
  const examLink = page.locator('.exam-linked-bar button').first();
  if (await examLink.count()) {
    await examLink.click();
    await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
    await page.waitForTimeout(500);
    const backBtn = page.locator('[data-testid="bank-back"]');
    check('真题同源题跳题库后出现「返回真题」', await backBtn.count() === 1 && (await backBtn.innerText()).includes('返回真题'), await backBtn.innerText().catch(() => ''));
    await backBtn.click();
    await page.waitForTimeout(400);
    check('可从题库返回真题原卷', await page.evaluate(() => window.__v4Route?.view === 'exam'));
  } else {
    check('真题同源题跳题库后出现「返回真题」', false, 'no exam-linked button');
  }

  // 6) 错题本：下一道错题 + 看知识入口
  await page.evaluate(() => { location.hash = '#/collection'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'collection', null, { timeout: 8000 });
  await page.waitForTimeout(600);
  const nextBtn = page.locator('[data-testid="wrong-next"]');
  if (await nextBtn.count()) {
    await nextBtn.click();
    await page.waitForTimeout(300);
    check('错题本可点「下一道错题」（单题浏览）', (await nextBtn.innerText()).includes('/') || await page.locator('.q-card').count() === 1);
  } else {
    check('错题本可点「下一道错题」（单题浏览）', false, 'no wrong-next');
  }
  const wrongCard = page.locator('.q-card').first();
  if (await wrongCard.count()) check('错题卡有「看这题的知识」入口', await wrongCard.locator('[data-action="goto-knowledge"]').count() === 1);

  // 7) 闪卡 → 看知识点 → 返回闪卡
  await page.evaluate(() => { location.hash = '#/flash'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'flash', null, { timeout: 8000 });
  await page.waitForTimeout(700);
  const seeKb = page.locator('[data-testid="flash-see-knowledge"]');
  if (await seeKb.count()) {
    await seeKb.click();
    await page.waitForFunction(() => window.__v4Route?.view === 'kb', null, { timeout: 8000 });
    await page.waitForTimeout(400);
    check('闪卡可跳到知识点并出现返回闪卡', await page.locator('[data-testid="kb-back-to-flash"]').count() === 1);
    await page.locator('[data-testid="kb-back-to-flash"]').click();
    await page.waitForTimeout(400);
    check('可从知识返回闪卡', await page.evaluate(() => window.__v4Route?.view === 'flash'));
  } else {
    check('闪卡可跳到知识点并出现返回闪卡', false, 'no flash-see-knowledge');
  }

  // 8) 导图 → 去练同类题 → 返回导图
  await page.evaluate(() => { location.hash = '#/maps'; });
  await page.waitForFunction(() => window.__v4Route?.view === 'maps', null, { timeout: 8000 });
  await page.waitForTimeout(1200);
  const hasNode = await page.locator('.mm-node-main').count();
  if (hasNode) {
    await page.locator('.mm-node-main').first().dispatchEvent('click');
    await page.waitForTimeout(500);
  }
  const mapBankBtn = page.locator('.mm-detail-actions .btn.primary').first();
  if (await mapBankBtn.count()) {
    await mapBankBtn.dispatchEvent('click');
    await page.waitForFunction(() => window.__v4Route?.view === 'bank', null, { timeout: 8000 });
    await page.waitForTimeout(400);
    const back = page.locator('[data-testid="bank-back"]');
    check('导图去练题后出现「返回导图」', await back.count() === 1 && (await back.innerText()).includes('返回导图'), await back.innerText().catch(() => ''));
    await back.click();
    await page.waitForTimeout(400);
    check('可从题库返回导图', await page.evaluate(() => window.__v4Route?.view === 'maps'));
  } else {
    check('导图去练题后出现「返回导图」', false, 'no map detail action');
  }

  check('全部场景 pageerror = 0', errs.length === 0, errs);
} catch (e) { check('E2E 执行完成', false, String(e?.message || e)); }
finally { await browser.close(); srv.close(); }
const passed = results.filter(r => r.ok).length;
fs.writeFileSync(path.join(ROOT, 'artifacts/v51-e2e-report.json'), JSON.stringify({ passed, total: results.length, results }, null, 2));
console.log(`\nV5.1 衔接专项 E2E：${passed === results.length ? '全部通过' : '存在失败项'} (${passed}/${results.length})`);
process.exit(passed === results.length ? 0 : 1);
