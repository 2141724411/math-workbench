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
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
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
    const expectedKp = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/core.json'), 'utf8')).outline.reduce((n, c) => n + c.items.length, 0);
    check(`考点梳理页面正常渲染（${expectedKp} 考点）`, (await page.locator(`text=${expectedKp}`).count()) > 0);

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

    // ===== 4. 模拟考场：闭卷随时改选项 + 不自动跳题 + 整卷复盘 + 刷新回看 =====
    const beforeMock = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('v4_state_backup') || '{}').records || {}).length);

    // v4.5（已确认产品规则变更）：桌面端回归 v4.4 分组经典侧栏，全部功能入口在侧栏分组直达；手机端仍为 4 个一级入口
    const classicCheck = await page.evaluate(() => {
      const shell = document.querySelector('.app-shell');
      const groups = [...document.querySelectorAll('.sidebar .nav-group-title')].map(e => e.textContent.trim());
      const navLabels = [...document.querySelectorAll('.sidebar .nav-item .nav-label')].map(e => e.textContent.trim());
      return {
        classic: !!shell?.classList.contains('desk-classic') && shell?.getAttribute('data-desktop-ui') === 'classic-v44',
        groups, navLabels,
        verText: document.querySelector('[data-testid="classic-version-tag"]')?.textContent || ''
      };
    });
    check('v4.5 桌面回归经典分组侧栏（含学习空间/训练/系统分组）', classicCheck.classic && ['学习空间','训练','系统'].every(g => classicCheck.groups.includes(g)), classicCheck);
    check('v4.5 经典侧栏完整直达题库/公式/错题/设置与登录按钮', ['题库练习','公式速查','错题收藏','设置备份'].every(t => classicCheck.navLabels.includes(t)) && classicCheck.verText.includes('v4.5'), classicCheck.navLabels);
    await page.evaluate(() => document.querySelector('.app-shell')?.classList.remove('sidebar-collapsed'));

    await page.evaluate(() => document.querySelector('[data-nav="mock"]')?.click());
    await page.waitForTimeout(400);
    await page.locator('button').filter({ hasText: '开始模考' }).first().click();
    await page.waitForSelector('[data-exam-mode="closed"]', { timeout: 10000 });
    await page.waitForTimeout(400);

    // 找到卷中第一道有选项的选择题
    let choiceFound = false;
    for (let guard = 0; guard < 20; guard++) {
      if (await page.locator('[data-mock-opt]').count()) { choiceFound = true; break; }
      const nextBtn = page.locator('button').filter({ hasText: '下一题' }).first();
      if (!(await nextBtn.count()) || await nextBtn.isDisabled()) break;
      await nextBtn.click();
      await page.waitForTimeout(150);
    }
    check('闭卷模式可定位到选择题且处于闭卷容器内', choiceFound, choiceFound);

    const qidLabel = await page.locator('.q-card .q-id').innerText();
    const doneBefore = await page.locator('.num-cell.done').count();
    await page.locator('[data-mock-opt="0"]').first().click();
    await page.waitForTimeout(100);
    const selAfterFirst = await page.locator('.q-opt.sel').evaluateAll(els => els.map(e => e.getAttribute('data-mock-opt')));
    await page.locator('[data-mock-opt="1"]').first().click();
    await page.waitForTimeout(100);
    const selAfterChange = await page.locator('.q-opt.sel').evaluateAll(els => els.map(e => e.getAttribute('data-mock-opt')));
    check('闭卷选项可反复改选（先选 A 再改 B 只高亮 B）', selAfterFirst.length === 1 && selAfterFirst[0] === '0' && selAfterChange.length === 1 && selAfterChange[0] === '1', { selAfterFirst, selAfterChange });

    await page.waitForTimeout(1000);
    const afterWait = await page.evaluate(() => ({
      qid: document.querySelector('.q-card .q-id')?.textContent,
      sel: [...document.querySelectorAll('.q-opt.sel')].map(e => e.getAttribute('data-mock-opt')),
      answeredText: document.querySelector('[data-mock-answered]')?.textContent || '',
      doneCells: document.querySelectorAll('.num-cell.done').length,
      leakedRight: document.querySelectorAll('.q-opt.right, .q-opt.wrong').length,
      leakedAns: document.querySelectorAll('.q-ans.show').length,
      sheetRightWrong: document.querySelectorAll('.num-cell.right, .num-cell.wrong').length
    }));
    const mAns = /已答\s*(\d+)/.exec(afterWait.answeredText);
    check('1 秒后未自动跳题且所选 B 未被定时器回滚冲掉', afterWait.qid === qidLabel && afterWait.sel.length === 1 && afterWait.sel[0] === '1', afterWait);
    check('顶部「已答」计数与答题卡已答格同步更新（不回退为 0）', mAns && Number(mAns[1]) === doneBefore + 1 && afterWait.doneCells === doneBefore + 1, { mAns, doneBefore, afterWait });
    check('闭卷考试中不提前暴露对错颜色与答案解析', afterWait.leakedRight === 0 && afterWait.leakedAns === 0 && afterWait.sheetRightWrong === 0, afterWait);

    // 刷新页面恢复中途作答，选项仍保留
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    await page.evaluate(() => document.querySelector('[data-nav="mock"]')?.click());
    await page.waitForTimeout(500);
    await page.locator('button').filter({ hasText: '继续作答' }).first().click();
    await page.waitForSelector('[data-exam-mode="closed"]', { timeout: 10000 });
    const resumedSel = await page.locator('.q-opt.sel').evaluateAll(els => els.map(e => e.getAttribute('data-mock-opt')));
    check('刷新页面后中途模考所选选项完整恢复', resumedSel.length === 1 && resumedSel[0] === '1', resumedSel);

    // 交卷评分 → 整张卷子全部列出
    await page.locator('.mock-topbar button').filter({ hasText: '交卷评分' }).first().click();
    await page.waitForSelector('.modal-card', { timeout: 5000 });
    await page.locator('.modal-card button').filter({ hasText: /^确认$/ }).first().click();
    await page.waitForSelector('.mock-review-item-card', { timeout: 15000 });
    await page.waitForTimeout(800);
    const reviewInfo = await page.evaluate(() => {
      const st = JSON.parse(localStorage.getItem('v4_state_backup') || '{}');
      const ml = st.mocklast;
      const cards = [...document.querySelectorAll('.mock-review-item-card')];
      return {
        total: ml?.total, qsLen: ml?.snapshot?.qs?.length, mlScore: ml?.score,
        cardsCount: cards.length,
        firstHead: cards[0]?.querySelector('b')?.textContent || '',
        lastHead: cards[cards.length - 1]?.querySelector('b')?.textContent || '',
        rightOpts: document.querySelectorAll('.review-opt.right').length,
        mockhistLen: st.mockhist?.length || 0
      };
    });
    check('交卷后默认展示完整一整张卷子（1~N 题全列出且与 mocklast 一致）',
      reviewInfo.qsLen === reviewInfo.total && reviewInfo.cardsCount === reviewInfo.total && reviewInfo.firstHead === '第 1 题' && reviewInfo.lastHead === `第 ${reviewInfo.total} 题`, reviewInfo);
    check('整卷复盘选择题标出正确答案、非选择题展示参考答案解析', reviewInfo.rightOpts >= 1 && (await page.locator('.mock-sol').count()) >= 1, reviewInfo);

    // 筛选切换：只看答对 / 错题与未答 / 全部题目
    const totalCards = reviewInfo.cardsCount;
    await page.locator('.mock-review-bar button').filter({ hasText: '只看答对' }).click();
    await page.waitForTimeout(150);
    const rightCardsCount = await page.locator('.mock-review-item-card').count();
    await page.locator('.mock-review-bar button').filter({ hasText: '错题与未答' }).click();
    await page.waitForTimeout(150);
    const wrongCardsCount = await page.locator('.mock-review-item-card').count();
    check('整卷复盘筛选「只看答对 / 错题与未答」数量互补正确', rightCardsCount + wrongCardsCount === totalCards, { rightCardsCount, wrongCardsCount, totalCards });
    await page.locator('.mock-review-bar button').filter({ hasText: '全部题目' }).first().click();
    await page.waitForTimeout(150);

    // 错题一键入本：不污染日常 records
    const wrongBeforeBtn = await page.evaluate(() => JSON.parse(localStorage.getItem('v4_state_backup') || '{}').wrong?.length || 0);
    await page.locator('button').filter({ hasText: '错题一键加入错题本' }).first().click();
    await page.waitForTimeout(700);
    const afterAddWrong = await page.evaluate(() => JSON.parse(localStorage.getItem('v4_state_backup') || '{}'));
    check('「错题一键加入错题本」不污染日常刷题 records', Object.keys(afterAddWrong.records || {}).length === beforeMock, { beforeMock, after: Object.keys(afterAddWrong.records || {}).length });
    check('「错题一键加入错题本」正确更新错题列表（错题数只增不减）', (afterAddWrong.wrong || []).length >= wrongBeforeBtn, { wrongBeforeBtn, after: (afterAddWrong.wrong || []).length });
    check('模考交卷自动生成百分制 mockhist 且不清零原历史', afterAddWrong.mockhist?.length >= 1 && typeof afterAddWrong.mockhist[afterAddWrong.mockhist.length - 1].score === 'number', afterAddWrong.mockhist?.slice(-1));

    // 刷新页面后整卷复盘仍完整可见（mocklast 持久化）
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    await page.evaluate(() => document.querySelector('[data-nav="mock"]')?.click());
    await page.waitForSelector('.mock-review-item-card', { timeout: 10000 });
    const cardsAfterReload = await page.locator('.mock-review-item-card').count();
    check('交卷后刷新页面，最近一次整卷复盘仍完整保留', cardsAfterReload === totalCards, { cardsAfterReload, totalCards });

    // ===== 4b. 微分方程 / 极限 / KB 公式框裸公式严检（克隆 DOM 剔除 .katex 后查文本） =====
    const cleanTextAudit = () => {
      const clone = document.body.cloneNode(true);
      clone.querySelectorAll('.katex, .intro-backdrop, .modal-backdrop, .toast-host').forEach(e => e.remove());
      const txt = clone.textContent || '';
      const braces = txt.match(/\^\{|_\{/g) || [];
      const cmds = txt.match(/\\(frac|dfrac|int|sum|lim|sqrt|infty|alpha|lambda)\b/g) || [];
      return { braces: braces.length, cmds: cmds.length, sample: txt.slice(0, 120), katex: document.querySelectorAll('.katex').length, mfrac: document.querySelectorAll('.mfrac').length };
    };
    await page.evaluate(() => document.querySelector('[data-nav="study"]')?.click());
    await page.waitForTimeout(400);
    await page.locator('.chapter-pills button').nth(7).click();
    await page.waitForTimeout(300);
    await page.locator('.toc-item').filter({ hasText: '8.1' }).first().click();
    await page.waitForTimeout(600);
    const odeAudit = await page.evaluate(cleanTextAudit);
    const defKatex = await page.locator('.study-content .def-c .katex').count();
    check('微分方程 8.1 正文与概念中的分式/次幂/积分均经 KaTeX 渲染且无 ^{ 残留',
      odeAudit.braces === 0 && odeAudit.cmds === 0 && defKatex >= 8 && odeAudit.mfrac >= 3, { odeAudit, defKatex });
    await page.screenshot({ path: path.join(SHOTS, 'desktop-study-8-1-math.png') });

    await page.locator('.chapter-pills button').nth(0).click();
    await page.waitForTimeout(300);
    await page.locator('.toc-item').filter({ hasText: '1.4 极限计算' }).first().click();
    await page.waitForTimeout(600);
    const limAudit = await page.evaluate(cleanTextAudit);
    check('极限计算 1.4 分式与幂指公式无 ^{ 裸露', limAudit.braces === 0 && limAudit.cmds === 0, limAudit);

    await page.evaluate(() => document.querySelector('[data-nav="kb"]')?.click());
    await page.waitForTimeout(400);
    await page.locator('.chapter-pills button').filter({ hasText: '微分方程' }).first().click();
    await page.waitForTimeout(300);
    await page.locator('.toc-item').filter({ hasText: '可分离变量' }).first().click();
    await page.waitForTimeout(600);
    const kbAudit = await page.evaluate(cleanTextAudit);
    const fmlBoxes = await page.locator('.kb-body-card .kb-fml').count();
    const metaKatex = await page.locator('.meta-card .katex').count();
    check('知识手册微分方程 fml 公式框恢复蓝色卡样式且公式 KaTeX 化、无 ^{ 残留',
      fmlBoxes >= 1 && kbAudit.braces === 0 && kbAudit.cmds === 0 && metaKatex >= 1, { fmlBoxes, metaKatex, kbAudit });
    await page.screenshot({ path: path.join(SHOTS, 'desktop-kb-ode-fml.png') });
    await ctx.close();
  }

  // ===== 4b. V4.4 《高数不挂科（上）》2025 最终版：原书翻阅 + 资料↔知识双向链接 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();
    attachErrors(page, 'v44');
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    await page.evaluate(() => document.querySelector('[data-nav="resources"]')?.click());
    await page.waitForSelector('[data-resource-id="buke-2025-pack"]');
    const bukeCard = page.locator('[data-resource-id="buke-2025-pack"]');
    const bukeText = await bukeCard.innerText();
    check('资料库显示《高数不挂科（上）》2025 最终版合集', bukeText.includes('高数不挂科') && bukeText.includes('66 页'), bukeText.slice(0, 80));
    await bukeCard.locator('button').filter({ hasText: '在线翻阅' }).click();
    await page.waitForSelector('.iv-stage img', { timeout: 10000 });
    const readerInfo = await page.evaluate(() => ({
      modal: Boolean(document.querySelector('.modal-card')),
      imgs: document.querySelectorAll('.iv-stage img').length,
      page: document.querySelector('[data-testid="iv-page"]')?.textContent || '',
      caption: document.querySelector('[data-testid="iv-caption"]')?.textContent || ''
    }));
    check('原书在线阅读器打开并显示第 1 页', readerInfo.modal && readerInfo.imgs >= 1 && readerInfo.page.startsWith('1 / 66'), readerInfo);
    await page.screenshot({ path: path.join(SHOTS, 'desktop-buke-reader.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await bukeCard.locator('button').filter({ hasText: '对应知识章节' }).click();
    await page.locator('.buke-chapter-item').filter({ hasText: '1.16' }).click();
    await page.waitForTimeout(600);
    const kbText = await page.locator('.main-content').innerText();
    check('资料可跳转对应知识章节 1.16', await page.evaluate(() => window.__v4Route?.view === 'kb') && kbText.includes('函数概念与性质'));
    check('知识库章节标题显示原书页码入口', /原书 P\d+/.test(kbText));
    await page.locator('.sec-head-row button').filter({ hasText: /原书 P\d+/ }).first().click();
    await page.waitForSelector('.iv-stage img', { timeout: 10000 });
    const bookPage = await page.evaluate(() => ({
      page: document.querySelector('[data-testid="iv-page"]')?.textContent || '',
      katexErr: document.querySelectorAll('.katex-error').length
    }));
    check('原书页码入口打开到真实对应页（P2 → 第 2 页）', bookPage.page.startsWith('2 / 66'), bookPage);
    await page.screenshot({ path: path.join(SHOTS, 'desktop-buke-bookpage.png') });
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  // ===== 4c. V4.3 资料 → 同源题 → 同步真题 → 知识/资料反向链路 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    const page = await ctx.newPage();
    attachErrors(page, 'v43');
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    await page.evaluate(() => document.querySelector('[data-nav="resources"]')?.click());
    await page.waitForSelector('[data-resource-id="linear-review-pack"]');
    await page.locator('.subject-tabs button').filter({ hasText: '线性代数' }).click();
    await page.waitForTimeout(200);
    const linearResources = await page.locator('.resource-card').count();
    check('资料库线性代数筛选显示该科资料', linearResources >= 10, linearResources);
    await page.locator('[data-resource-id="linear-review-pack"] button').filter({ hasText: '同源练习' }).click();
    await page.waitForSelector('.q-card[data-qid="la1-q01"]');
    const linkedQ = qsData.find(q => q.id === 'la1-q01');
    const bankCard = page.locator('.q-card[data-qid="la1-q01"]');
    await bankCard.locator('.q-opt').nth(Number(linkedQ.ans)).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('v4_state_backup') || '{}').records?.['la1-q01']?.ok === true, null, { timeout: 8000 });
    check('资料库跳转题库同 ID 题并完成 C++ 判分', true);
    await bankCard.locator('button').filter({ hasText: '同步真题' }).click();
    await page.waitForSelector('.q-card[data-qid="la1-q01"]');
    const examCard = page.locator('.q-card[data-qid="la1-q01"]');
    check('同步真题复用题库题卡并显示同一作答记录', (await examCard.innerText()).includes('已做·对') && (await page.locator('.exam-linked-bar').filter({ hasText: 'la1-q01' }).innerText()).includes('la1-q01'));
    await examCard.locator('button').filter({ hasText: '来源资料' }).click();
    await page.waitForSelector('[data-resource-id="linear-review-pack"].is-highlighted');
    check('真题可反向定位来源资料合集', await page.evaluate(() => window.__v4Route?.view === 'resources'));
    await page.locator('[data-resource-id="linear-review-pack"] button').filter({ hasText: '关联知识' }).click();
    await page.waitForTimeout(500);
    check('资料可反向定位线性代数知识手册', await page.evaluate(() => window.__v4Route?.view === 'kb') && (await page.locator('.main-content').innerText()).includes('行列式'));
    await page.evaluate(() => document.querySelector('[data-nav="study"]')?.click());
    await page.waitForTimeout(250);
    await page.locator('.subject-tabs button').filter({ hasText: '线性代数' }).click();
    await page.waitForTimeout(300);
    const linearStudy = await page.locator('.main-content').innerText();
    check('线代自学课堂含核心公式、易错陷阱与开悟笔记', linearStudy.includes('核心公式') && linearStudy.includes('易错') && linearStudy.includes('开悟笔记'));
    await page.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
    await page.waitForTimeout(250);
    await page.locator('.subject-tabs button').filter({ hasText: '概率论与数理统计' }).click();
    await page.waitForTimeout(300);
    check('概率公式筛选有实际 KaTeX 内容', (await page.locator('.formula-sheet-card').count()) > 0 && (await page.locator('.katex').count()) > 0);
    await page.screenshot({ path: path.join(SHOTS, 'desktop-v43-probability-formula.png') });
    await ctx.close();
  }

  // ===== 5. 移动端 375×812 全 15 视图浅色/深色巡检：裸 LaTeX、katex-error、横向溢出 =====
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    attachErrors(page, 'mobile');
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__V4_READY__ === true, null, { timeout: 30000 });
    await closeIntroIfOpen(page);
    const ALL = ['study', 'outline', 'kb', 'formula', 'resources', 'bank', 'exam', 'mock', 'papers', 'maps', 'flash', 'collection', 'tree', 'about', 'settings'];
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
          const clone = document.body.cloneNode(true);
          clone.querySelectorAll('.katex, .intro-backdrop, .modal-backdrop, .toast-host').forEach(e => e.remove());
          const txt = clone.textContent || '';
          const bare = txt.match(/\^\{|_\{|\\(frac|dfrac|lim|int|sum|sqrt|infty)\b/g) || [];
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
        check(`移动端 ${theme}/${v} 路由正确、无 katex-error、无裸 LaTeX/^{ 花括号`, info.route === v && info.katexErr === 0 && info.bareCount === 0 && info.dollars === 0, info);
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
    await page.evaluate(() => document.querySelector('[data-nav="resources"]')?.click());
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-light-resources-v43.png') });
    await page.evaluate(() => document.querySelector('[data-nav="study"]')?.click());
    await page.waitForTimeout(250);
    await page.locator('.subject-tabs button').filter({ hasText: '线性代数' }).click();
    await page.waitForTimeout(300);
    const mobileLinear = await page.locator('.main-content').innerText();
    check('手机端线代课堂可切换且包含公式与开悟笔记', mobileLinear.includes('核心公式') && mobileLinear.includes('开悟笔记'));
    await page.screenshot({ path: path.join(SHOTS, 'mobile-light-linear-study-v43.png') });
    await page.evaluate(() => document.querySelector('[data-nav="formula"]')?.click());
    await page.waitForTimeout(250);
    await page.locator('.subject-tabs button').filter({ hasText: '概率论与数理统计' }).click();
    await page.waitForTimeout(300);
    check('手机端概率公式可切换且无页面横向溢出', (await page.locator('.formula-sheet-card').count()) > 0 && await page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 2));
    await page.screenshot({ path: path.join(SHOTS, 'mobile-light-probability-formula-v43.png') });
    report.details.mobileAudit = viewAudit;
    // V5.2：手机访问主站自动进入手机端网页专属壳（不再有抽屉/侧栏）
    const shellAudit = await page.evaluate(() => {
      const bn = [...document.querySelectorAll('.bottom-nav [data-hub]')];
      const rects = bn.map(el => el.getBoundingClientRect());
      const sb = document.querySelector('.sidebar');
      const menu = document.querySelector('.menu-btn');
      const mf = document.getElementById('app-manifest');
      return {
        cls: document.documentElement.classList.contains('mw-mobile'),
        bnCount: bn.length,
        bnVisible: rects.every(r => r.width > 40 && r.height >= 44 && r.bottom <= window.innerHeight + 1),
        sidebarHidden: !sb || getComputedStyle(sb).display === 'none',
        menuHidden: !menu || getComputedStyle(menu).display === 'none',
        manifest: mf ? mf.getAttribute('href') : '',
        overflowX: document.documentElement.scrollWidth - window.innerWidth
      };
    });
    check('手机端进入专属壳：无侧栏/汉堡，底部 4 Tab 可见且触控 ≥ 44px', shellAudit.cls && shellAudit.sidebarHidden && shellAudit.menuHidden && shellAudit.bnCount === 4 && shellAudit.bnVisible && shellAudit.overflowX <= 2 && /manifest-mobile/.test(shellAudit.manifest), shellAudit);
    const bnLabels = await page.locator('.bottom-nav [data-hub] span').allInnerTexts();
    check('手机底部 Tab 为 4 个一级入口（学习/练习/分析/我的）', bnLabels.length === 4 && bnLabels.map(t => t.trim()).join('') === '学习练习分析我的', bnLabels);
    await page.screenshot({ path: path.join(SHOTS, 'mobile-v52-shell.png') });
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
