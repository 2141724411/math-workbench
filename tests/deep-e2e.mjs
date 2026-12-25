#!/usr/bin/env node
// V4 深层 E2E 验收：旧数据迁移、错题重练两次移出、模考交卷、全视图裸 LaTeX/移动端巡检、PWA 离线刷新
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'artifacts', 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const qsData = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/questions.json'), 'utf8')).questions;
const ansOf = id => Number(qsData.find(q => String(q.id) === String(id)).ans);

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.woff': 'font/woff', '.ttf': 'font/ttf', '.webmanifest': 'application/manifest+json'
};
const server = http.createServer((req, res) => {
  const u = decodeURIComponent((req.url || '/').split('?')[0]);
  let p = path.join(DIST, u === '/' ? 'index.html' : u);
  if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(4175, '127.0.0.1', r));

const browser = await chromium.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files']
});

const report = { pass: false, checks: [], details: {}, pageErrors: [] };
function check(name, ok, detail) {
  report.checks.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? '[PASS]' : '[FAIL]'} ${name}${ok ? '' : ' → ' + JSON.stringify(detail)}`);
}
async function closeIntroIfOpen(page) {
  for (let i = 0; i < 5; i++) {
    const btn = page.locator('.intro-actions .btn.primary').first();
    if (await btn.count() && await btn.isVisible()) { await btn.click(); await page.waitForTimeout(200); }
    else break;
  }
}
function attachErrors(page, tag) {
  page.on('pageerror', e => report.pageErrors.push(`${tag}: ${String(e)}`));
}

try {
  // ===== 1. v2_* 旧数据端到端迁移 + 不兼容中途卷保护 + 刷新持久化 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    await ctx.addInitScript(() => {
      if (localStorage.getItem('__deep_seeded__')) return;
      localStorage.setItem('__deep_seeded__', '1');
      const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
      put('v2_mastered', ['0-0', '0-1', '2-3']);
      put('v2_records', { '1': { ok: true, time: 1700000000000 }, '2': { ok: false, time: 1700000100000 } });
      put('v2_wrong', ['2']);
      put('v2_wronghits', { '2': 0 });
      put('v2_fav', ['3']);
      put('v2_studyDone', ['c1s1']);
      put('v2_checkins', ['2026-12-20', '2026-12-21']);
      put('v2_notes', { '2': '我的极限笔记 🚀📌' });
      put('v2_reasons', { '2': { r: 'concept', ts: 1700000100000 } });
      put('v2_theme', 'dark');
      put('v2_examdate', '2027-12-20');
      // 旧版进行中的模考卷（字段结构为 q/options/solution/answer，不可直接当 V4 AST 渲染）
      put('v2_mocksave', { name: '旧版未完成卷', custom: false, paperIdx: 0, qs: [{ id: 9, q: '旧题', options: ['1', '2'], answer: 0, solution: '' }], idx: 0, ans: {}, startTs: Date.now() });
    });
    const page = await ctx.newPage();
    attachErrors(page, 'legacy');
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    await page.waitForTimeout(800);

    const snap1 = await page.evaluate(() => JSON.parse(localStorage.getItem('v4_state_backup') || 'null'));
    report.details.migration = {
      mastered: snap1 && Object.keys(snap1.mastered || {}),
      wrong: snap1?.wrong, notes: snap1?.notes, mocksave: snap1?.mocksave,
      report: await page.evaluate(() => JSON.parse(localStorage.getItem('v4_migration_report') || 'null'))
    };
    check('旧 v2_mastered 3 个考点完整迁移', snap1 && Object.keys(snap1.mastered).sort().join(',') === '0-0,0-1,2-3', Object.keys(snap1?.mastered || {}));
    check('旧 v2_records / v2_wrong / v2_fav 完整迁移', snap1 && Object.keys(snap1.records).length === 2 && snap1.wrong.includes('2') && snap1.fav.includes('3'), { wrong: snap1?.wrong, fav: snap1?.fav });
    check('旧笔记含 4 字节 emoji（🚀📌）无损迁移', snap1?.notes?.['2'] === '我的极限笔记 🚀📌', snap1?.notes);
    check('旧主题 dark 与错因 concept 迁移生效', snap1?.settings?.theme === 'dark' && snap1?.reasons?.['2']?.r === 'concept', snap1?.settings);
    check('旧版不兼容的中途模考存档被安全重置而非渲染空白卷', snap1 && snap1.mocksave === null, snap1?.mocksave);

    // 考点梳理视图实际勾选状态
    await page.evaluate(() => document.querySelector('[data-nav="outline"]')?.click());
    await page.waitForTimeout(400);
    const masterStatText = await page.locator('.stat-row, .stat-card').allInnerTexts().catch(() => []);
    check('考点梳理页面正常渲染（134 考点）', (await page.locator('text=134').count()) > 0);

    // 刷新后仍从 IDB v4 快照恢复，不被遗留 v2_* 覆盖
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await page.waitForTimeout(500);
    const snap2 = await page.evaluate(() => JSON.parse(localStorage.getItem('v4_state_backup') || 'null'));
    check('刷新后从 IDB 恢复迁移数据且 emoji 笔记仍在', snap2?.notes?.['2'] === '我的极限笔记 🚀📌' && Object.keys(snap2?.mastered || {}).length === 3, snap2?.notes);

    // ===== 2. 错题重练「连对 2 次移出」UI 流程 =====
    await page.evaluate(() => document.querySelector('[data-nav="collection"]')?.click());
    await page.waitForTimeout(500);
    await page.locator('button').filter({ hasText: '错题重练' }).first().click();
    await page.waitForTimeout(500);
    const card = page.locator('.q-card[data-qid="2"]');
    check('错题重练模式显示迁移错题 #2', (await card.count()) === 1, await page.locator('.q-card').count());
    const correct2 = ansOf('2');
    await card.locator('.q-opt').nth(correct2).click();
    await page.waitForFunction(() => {
      const s = JSON.parse(localStorage.getItem('v4_state_backup') || '{}');
      return s.wronghits && s.wronghits['2'] === 1 && Array.isArray(s.wrong) && s.wrong.includes('2');
    }, null, { timeout: 8000 });
    check('错题重练第 1 次答对：连对计数 1，仍在错题本', true);

    // 再次点击同一正确选项（重新渲染后按钮仍可用）
    await page.locator('.q-card[data-qid="2"] .q-opt').nth(correct2).click();
    await page.waitForFunction(() => {
      const s = JSON.parse(localStorage.getItem('v4_state_backup') || '{}');
      return Array.isArray(s.wrong) && !s.wrong.includes('2');
    }, null, { timeout: 8000 });
    check('错题重练第 2 次答对：自动移出错题本', true);

    // ===== 3. 普通练习：答错入错题、答对立即移出 =====
    await page.evaluate(() => document.querySelector('[data-nav="bank"]')?.click());
    await page.waitForTimeout(600);
    const q1 = page.locator('.q-card[data-qid="1"]').first();
    const c1 = ansOf('1');
    const wrong1 = (c1 + 1) % 4;
    await q1.locator('.q-opt').nth(wrong1).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('v4_state_backup') || '{}').wrong?.includes('1'), null, { timeout: 8000 });
    await q1.locator('.q-opt').nth(c1).click();
    await page.waitForFunction(() => !JSON.parse(localStorage.getItem('v4_state_backup') || '{}').wrong?.includes('1'), null, { timeout: 8000 });
    check('普通练习 #1 答错进错题本、再答对立即移出', true);

    // ===== 4. 模考完整交卷流程（部分作答 → 确认交卷 → 出分与历史） =====
    const beforeMock = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('v4_state_backup') || '{}').records || {}).length);
    await page.evaluate(() => document.querySelector('[data-nav="mock"]')?.click());
    await page.waitForTimeout(400);
    await page.locator('button').filter({ hasText: '开始模考' }).first().click();
    await page.waitForSelector('.q-card', { timeout: 10000 });
    // 若当前题有选项则选一个，再交卷
    if (await page.locator('.q-card .q-opt').count()) await page.locator('.q-card .q-opt').first().click();
    await page.waitForTimeout(300);
    await page.locator('button').filter({ hasText: '交卷评分' }).first().click();
    await page.waitForSelector('.modal-card', { timeout: 5000 });
    await page.locator('.modal-card button').filter({ hasText: /^确认$/ }).first().click();
    await page.locator('button').filter({ hasText: '再来一套' }).first().waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(800);
    const afterMock = await page.evaluate(() => JSON.parse(localStorage.getItem('v4_state_backup') || '{}'));
    check('模考交卷生成历史成绩 mockhist（百分制）', afterMock.mockhist?.length >= 1 && typeof afterMock.mockhist[afterMock.mockhist.length - 1].score === 'number', afterMock.mockhist);
    check('模考答题不污染日常 records 与 wrong（与 v3 规则一致）', Object.keys(afterMock.records || {}).length === beforeMock, { beforeMock, after: Object.keys(afterMock.records || {}).length });
    await ctx.close();
  }

  // ===== 5. 移动端 375×812 全 14 视图浅色/深色巡检：裸 LaTeX、katex-error、横向溢出 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    attachErrors(page, 'mobile');
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    const ALL = ['study', 'outline', 'kb', 'formula', 'bank', 'exam', 'mock', 'papers', 'maps', 'flash', 'collection', 'tree', 'about', 'settings'];
    const viewAudit = {};
    for (const theme of ['light', 'dark']) {
      // 通过顶栏按钮切换主题（移动端顶栏按钮也可直接 DOM click）
      await page.evaluate(async (t) => {
        const btn = [...document.querySelectorAll('button.top-btn')][0];
        const cur = document.documentElement.dataset.theme;
        if (cur !== t && btn) btn.click();
      }, theme);
      await page.waitForTimeout(350);
      for (const v of ALL) {
        await page.evaluate((id) => {
          const el = document.querySelector(`[data-nav="${id}"]`);
          if (el) el.click();
        }, v);
        await page.waitForTimeout(280);
        const info = await page.evaluate(() => {
          const txt = document.body.innerText;
          const bare = txt.match(/\\(frac|dfrac|lim|int|sum|sqrt|infty)\s*[{^(]|\\left|\\right/g) || [];
          const dollars = (txt.match(/\$/g) || []).length;
          return {
            route: window.__v4Route?.view,
            katex: document.querySelectorAll('.katex').length,
            katexErr: document.querySelectorAll('.katex-error').length,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            bareCount: bare.length, bareSample: bare.slice(0, 4), dollars,
            bodyLen: txt.length
          };
        });
        viewAudit[`${theme}:${v}`] = info;
        check(`移动端 ${theme}/${v} 路由正确、无 katex-error、无裸 LaTeX`, info.route === v && info.katexErr === 0 && info.bareCount === 0 && info.dollars === 0, info);
        check(`移动端 ${theme}/${v} 无页面级横向溢出`, info.overflowX <= 2, info.overflowX);
      }
    }
    await page.evaluate(() => document.querySelector('[data-nav="study"]')?.click());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-dark-study.png') });
    await page.evaluate(() => document.querySelector('button.top-btn')?.click());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-light-study.png') });
    await page.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-light-formula.png') });
    report.details.mobileAudit = viewAudit;
    await ctx.close();
  }

  // ===== 6. PWA 离线刷新（Service Worker 预缓存 + Worker WASM） =====
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'allow' });
    const page = await ctx.newPage();
    attachErrors(page, 'pwa');
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    await page.evaluate(() => navigator.serviceWorker.ready);
    // 首次安装 clients.claim 后已有 controller；若尚未控制则刷新一次取得控制权
    const ctrl1 = await page.evaluate(() => Boolean(navigator.serviceWorker.controller));
    if (!ctrl1) {
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    }
    await page.waitForTimeout(1500);
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await page.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
    await page.waitForTimeout(500);
    const offlineInfo = await page.evaluate(() => ({
      transport: window.__v4Route?.transport,
      katex: document.querySelectorAll('.katex').length,
      katexErr: document.querySelectorAll('.katex-error').length,
      controlled: Boolean(navigator.serviceWorker.controller)
    }));
    report.details.pwaOffline = offlineInfo;
    check('PWA 断网刷新后应用完整启动且公式渲染正常', offlineInfo.katex > 0 && offlineInfo.katexErr === 0, offlineInfo);
    await ctx.setOffline(false);
    await ctx.close();
  }

  check('全部浏览器场景 pageerror = 0', report.pageErrors.length === 0, report.pageErrors);
  report.pass = report.checks.every(c => c.ok);
} catch (e) {
  report.error = String(e?.stack || e);
  report.pass = false;
  console.error('[E2E EXCEPTION]', e);
} finally {
  await browser.close();
  server.close();
}

fs.writeFileSync(path.join(ROOT, 'artifacts/deep-e2e-report.json'), JSON.stringify(report, null, 2));
console.log(`\n深层 E2E 结果：${report.pass ? '全部通过' : '存在失败项'} (${report.checks.filter(c => c.ok).length}/${report.checks.length}) → artifacts/deep-e2e-report.json`);
process.exit(report.pass ? 0 : 1);
