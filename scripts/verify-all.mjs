#!/usr/bin/env node
// V4.0 一键总验收脚本
// 用法：node scripts/verify-all.mjs [--skip-android] [--with-content]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ART = path.join(ROOT, 'artifacts');
fs.mkdirSync(ART, { recursive: true });
const args = process.argv.slice(2);
const SKIP_ANDROID = args.includes('--skip-android');
const SKIP_CONTENT = args.includes('--skip-content');

const results = [];
let currentLog = '';
function run(name, cmd, cmdArgs, opts = {}) {
  const t0 = Date.now();
  process.stdout.write(`\n===== [RUN] ${name} =====\n`);
  const r = spawnSync(cmd, cmdArgs, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...opts.env },
    ...opts,
  });
  const out = `${r.stdout || ''}\n${r.stderr || ''}`;
  const tail = out.trim().split('\n').slice(-18).join('\n');
  console.log(tail);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  const ok = r.status === 0;
  results.push({ name, ok, exitCode: r.status, seconds: Number(sec) });
  console.log(`===== [${ok ? 'PASS' : 'FAIL'}] ${name} (${sec}s, exit=${r.status}) =====`);
  currentLog += `\n## ${name}\nexit=${r.status}\n${out.slice(-12000)}\n`;
  return ok;
}

function assertCheck(name, fn) {
  const t0 = Date.now();
  try {
    const detail = fn();
    results.push({ name, ok: true, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)), detail });
    console.log(`[PASS] ${name}`, detail !== undefined ? JSON.stringify(detail).slice(0, 300) : '');
    return true;
  } catch (e) {
    results.push({ name, ok: false, error: String(e?.message || e) });
    console.error(`[FAIL] ${name}:`, e?.message || e);
    return false;
  }
}

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, exts));
    else if (exts.some(x => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

// 1. C++20 原生单元测试（普通 + ASan/UBSan）
run('C++20 单元测试 (Debug)', 'cmake', [
  '-S', 'cpp', '-B', 'build/cpp-tests', '-DCMAKE_BUILD_TYPE=Debug', '-DMATHCORE_BUILD_TESTS=ON', '-DMATHCORE_ENABLE_ASAN=OFF',
]);
run('C++20 单元测试编译与 ctest', 'bash', ['-c', 'cmake --build build/cpp-tests -j 4 && ctest --test-dir build/cpp-tests --output-on-failure']);

run('C++20 ASan/UBSan 配置', 'cmake', [
  '-S', 'cpp', '-B', 'build/cpp-asan', '-DCMAKE_BUILD_TYPE=Debug', '-DMATHCORE_BUILD_TESTS=ON', '-DMATHCORE_ENABLE_ASAN=ON',
]);
run('C++20 ASan/UBSan 测试', 'bash', ['-c', 'cmake --build build/cpp-asan -j 4 && ctest --test-dir build/cpp-asan --output-on-failure']);

// 2. TypeScript 类型检查
run('TypeScript strict 类型检查', 'npx', ['tsc', '--noEmit']);

// 3. 内容管线严检（含离线裸公式识别）
if (!SKIP_CONTENT) run('内容管线重建与 KaTeX 严检（含裸公式转换）', 'node', ['tools/content-pipeline/build-content.mjs']);
assertCheck('内容管线报告：KaTeX 0 错误 + 裸公式零回退 + Schema 通过 + 题库数量', () => {
  const r = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/content-pipeline/validation-report.json'), 'utf8'));
  if (r.katexErrors !== 0 || r.mathNodesStrictChecked < 10000) throw new Error(`KaTeX 检查异常: ${JSON.stringify(r)}`);
  if (r.bareMathFallbackCount !== 0) throw new Error(`存在未转裸公式回退: ${r.bareMathFallbackCount}`);
  if (r.schemaValidation !== 'Ajv draft-07 PASS') throw new Error('Schema 校验未通过');
  if (r.legacyQuestionsCount !== 644) throw new Error(`原高数查重后题库数量异常（应 644）: ${r.legacyQuestionsCount}`);
  if (r.expandedQuestionsCount <= 0) throw new Error(`扩充题库数量异常: ${r.expandedQuestionsCount}`);
  if (r.sh750QuestionsCount !== 750) throw new Error(`宋浩750题库数量异常（应 750）: ${r.sh750QuestionsCount}`);
  // 题库总数 = 五个来源之和（原高数查重后 + 扩充 + 宋浩750 + 半期 + 线代/概率全卷）
  const sourcesSum = r.legacyQuestionsCount + r.expandedQuestionsCount + r.sh750QuestionsCount + r.rdyQuestionsCount + r.lqQuestionsCount + r.sh450QuestionsCount + (r.zjuExamsOcrCount || 0);
  if (r.sh450QuestionsCount !== 159) throw new Error(`宋浩线代 SH450 来源题数异常（应 159）: ${r.sh450QuestionsCount}`);
  if (r.zjuExamsOcrCount !== 34) throw new Error(`浙大高数 OCR 来源题数异常（应 34）: ${r.zjuExamsOcrCount}`);
  if (r.questionsCount !== sourcesSum) throw new Error(`题库总数异常: ${r.questionsCount} ≠ 各来源之和 ${sourcesSum}`);
  // 知识点数不再写死：从 outline 的线代/概率章推导，防止「改内容忘了改门禁」
  if (r.examsCount <= 14 || r.resourcesCount < 32 || r.expandedStudyChapters !== 18) throw new Error(`V4.3 内容数量异常: ${JSON.stringify(r)}`);
  if (r.lectureCardsCount !== 42 || r.lectureMapsCount !== 7) throw new Error(`讲义 v2 资源数量异常: 精卡=${r.lectureCardsCount}, 导图=${r.lectureMapsCount}`);
  if (r.dedupAliasCount !== 10) throw new Error(`dedupAlias 映射数量异常: ${r.dedupAliasCount}`);
  const dd = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/content-pipeline/dedup-report.json'), 'utf8'));
  if (dd.status !== 'PASS' || dd.unreviewedCount !== 0 || dd.finalCount !== 644) throw new Error('题库查重审计报告未 PASS');
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/maps.json'), 'utf8'));
  if (mapsJson.netdiskMindmap || mapsJson.lectureDocs.length !== 13) throw new Error('网盘脑图未下线或经典公式 13 篇缺失');
  const mediaJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/media.json'), 'utf8'));
  for (const c of mapsJson.lectureCards) {
    if (!mediaJson.mediaFiles[c.src] || mediaJson.mediaFiles[c.src].mime !== 'image/webp') throw new Error(`精卡 WebP 未登记进 mediaFiles（离线单文件将无法显示）: ${c.src}`);
  }
  return { katexNodes: r.mathNodesStrictChecked, bareConverted: r.bareMathConvertedSpans, bareFallback: r.bareMathFallbackCount, katexErrors: r.katexErrors, questions: r.questionsCount, lectureCards: r.lectureCardsCount, lectureMaps: r.lectureMapsCount };
});

assertCheck('V4.3 三科内容与资料—题库—真题双向关联', () => {
  const core = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/core.json'), 'utf8'));
  const qb = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/questions.json'), 'utf8'));
  const eb = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/exams.json'), 'utf8'));
  const qMap = new Map(qb.questions.map(q => [String(q.id), q]));
  if (qMap.size !== qb.questions.length) throw new Error('题库题目 ID 不唯一');
  const resourceIds = new Set(core.resources.map(r => r.id));
  const roots = core.resources.filter(r => !r.parentId);
  // 资料合集：写死具体个数会在新增合集时误报，改为「不得少于既有下限」+ 关键合集单独断言
  if (resourceIds.size !== core.resources.length || roots.length < 5) throw new Error(`资料 ID 或资料合集数量异常（应至少 5 个合集，实际 ${roots.length}）`);
  // V4.4：《高数不挂科（上）》2025 最终版 —— 原书合集、66 页逐页图、18 节双向关联与开悟笔记
  const buke = core.resources.find(r => r.id === 'buke-2025-pack');
  if (!buke) throw new Error('缺少资料合集 buke-2025-pack');
  if (!buke.pages || buke.pages.length !== 66) throw new Error(`不挂科逐页图应为 66 页，实际 ${buke.pages?.length || 0}`);
  if (!buke.kbRefs || buke.kbRefs.length !== 18) throw new Error('不挂科资料应关联 18 节知识章节');
  for (const p of buke.pages) {
    const abs = path.join(ROOT, 'public', p);
    if (!fs.existsSync(abs)) throw new Error(`不挂科页图缺失: ${p}`);
    if (!core.resources || !JSON.parse(fs.readFileSync(path.join(ROOT, 'public/content/media.json'), 'utf8')).mediaFiles[p]) throw new Error(`不挂科页图未登记 mediaFiles: ${p}`);
  }
  const bukeSecs = core.kb.flatMap(c => c.secs.filter(s => s.t.includes('不挂科')));
  if (bukeSecs.length !== 18) throw new Error(`不挂科知识章节应为 18 节，实际 ${bukeSecs.length}`);
  for (const s of bukeSecs) {
    if (!Number.isInteger(s.book?.page) || s.book.page < 1 || s.book.page > 66) throw new Error(`不挂科章节原书页码异常: ${s.t}`);
    if (!s.blocks.some(b => b.t === 'insight')) throw new Error(`不挂科章节缺少开悟笔记: ${s.t}`);
  }
  for (const q of qb.questions) for (const rid of q.resourceIds || []) {
    if (!resourceIds.has(rid)) throw new Error(`题目 ${q.id} 引用了不存在的资料 ${rid}`);
  }
  // 套卷分两类口径：精选转录卷（带资料、逐题文本）与线代/概率全卷（题干为原卷切片图）
  const SELECTED_EXAM_IDS = ['ca-2020-selected', 'la-mock1-selected', 'pr-test1-selected', 'pr-test2-selected'];
  const selectedExams = eb.exams.filter(e => SELECTED_EXAM_IDS.includes(e.id));
  const fullExams = eb.exams.filter(e => String(e.id).startsWith('lq-'));
  if (selectedExams.length !== SELECTED_EXAM_IDS.length) throw new Error(`精选转录卷应为 ${SELECTED_EXAM_IDS.length} 套，实际 ${selectedExams.length}`);
  if (fullExams.length !== 7) throw new Error(`线代/概率全卷应为 7 套，实际 ${fullExams.length}`);
  let syncedItems = 0;
  for (const e of [...selectedExams, ...fullExams]) {
    for (const rid of e.resourceIds || []) if (!resourceIds.has(rid)) throw new Error(`试卷 ${e.id} 引用了不存在的资料 ${rid}`);
    for (const item of e.questions) {
      const bankQ = qMap.get(String(item.id));
      if (!bankQ) throw new Error(`真题 ${e.id}/${item.id} 没有题库同 ID 题`);
      if (JSON.stringify(bankQ.qAst) !== JSON.stringify(item.qAst) || JSON.stringify(bankQ.expAst) !== JSON.stringify(item.solutionAst)) throw new Error(`同源题内容不一致: ${item.id}`);
      if (!(bankQ.inExams || []).includes(e.name)) throw new Error(`题库题 ${item.id} 缺少反向真题标记`);
      syncedItems++;
    }
  }
  const addedChapters = core.study.filter(c => c.subject === 'linear' || c.subject === 'probability');
  if (addedChapters.length !== 18) throw new Error(`线代/概率章节应为 18，实际 ${addedChapters.length}`);
  // 知识点数：与 outline 的线代/概率章条目数必须一致（内容管线报告与实际产物对账，不再两处写死数字）
  const outlineKp = core.outline.filter(c => c.subject === 'linear' || c.subject === 'probability').reduce((a, c) => a + (c.items || []).length, 0);
  const reportKp = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/content-pipeline/validation-report.json'), 'utf8')).expandedKnowledgePoints;
  if (outlineKp !== reportKp) throw new Error(`知识点数与内容管线报告不一致: outline=${outlineKp}, report=${reportKp}`);
  for (const c of addedChapters) for (const s of c.sections) {
    if (!s.defs?.length || !s.formulas?.length || !s.traps?.length || !s.notes?.length) throw new Error(`章节基本知识/公式/陷阱/开悟笔记不完整: ${c.id}`);
  }
  if (!qb.flashDeck.some(c => c.subject === 'linear') || !qb.flashDeck.some(c => c.subject === 'probability')) throw new Error('线代或概率闪卡缺失');
  return { legacyQuestions: 644, totalQuestions: qb.questions.length, selectedExams: selectedExams.length, fullExams: fullExams.length, syncedItems, resources: core.resources.length, addedChapters: addedChapters.length, outlineKp };
});

// 4. 源码安全审计
assertCheck('源码安全审计：dangerouslySetInnerHTML 唯一入口 / 零 eval / 零 new Function', () => {
  const files = walk(path.join(ROOT, 'src'), ['.ts', '.tsx', '.js', '.jsx']);
  let dsi = 0, ev = 0, nf = 0;
  const dsiFiles = [];
  for (const f of files) {
    const s = fs.readFileSync(f, 'utf8');
    const d = (s.match(/dangerouslySetInnerHTML/g) || []).length;
    dsi += d;
    if (d) dsiFiles.push(path.relative(ROOT, f));
    ev += (s.match(/\beval\s*\(/g) || []).length;
    nf += (s.match(/\bnew\s+Function\s*\(/g) || []).length;
  }
  if (dsi !== 1 || dsiFiles[0] !== 'src/components/ui.tsx') throw new Error(`dangerouslySetInnerHTML 分布异常: ${dsi} @ ${dsiFiles}`);
  if (ev !== 0 || nf !== 0) throw new Error(`动态代码执行调用不为零: eval=${ev}, new Function=${nf}`);
  return { dangerouslySetInnerHTML: dsi, file: dsiFiles[0], eval: ev, newFunction: nf };
});

assertCheck('仓库敏感文件检查：无 keystore / 密码文件被 git 追踪', () => {
  const r = spawnSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' });
  const tracked = (r.stdout || '').split('\n').filter(Boolean);
  const bad = tracked.filter(p => p.endsWith('.jks') || p.endsWith('.keystore') || p.endsWith('keystore.properties') || p.endsWith('local.properties'));
  if (bad.length) throw new Error('存在被 git 追踪的敏感文件: ' + bad.join(', '));
  return { trackedCount: tracked.length, sensitiveTracked: 0 };
});

// 5. Web / 单文件构建与浏览器冒烟、深层 E2E
run('C++20 WASM 内核重编（与 C++ 源码同步）', 'bash', ['scripts/build-wasm.sh']);
run('Web + PWA 分包构建', 'pnpm', ['run', 'build:web']);
assertCheck('V5.2 手机端网页专属构建产物齐全（mobile.html / 手机 manifest / SW 预缓存）', () => {
  for (const f of ['dist/index.html', 'dist/mobile.html', 'dist/manifest-mobile.webmanifest', 'dist/sw.js']) {
    if (!fs.existsSync(path.join(ROOT, f))) throw new Error('缺少构建产物: ' + f);
  }
  const sw = fs.readFileSync(path.join(ROOT, 'dist/sw.js'), 'utf8');
  if (!sw.includes("'./mobile.html'")) throw new Error('SW 预缓存缺少 mobile.html');
  if (!sw.includes('isMobileEntry')) throw new Error('SW 导航回退未区分 mobile.html');
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'dist/manifest-mobile.webmanifest'), 'utf8'));
  if (mf.start_url !== './mobile.html' || mf.display !== 'standalone' || mf.orientation !== 'portrait') throw new Error('手机 manifest 配置异常: ' + JSON.stringify(mf).slice(0, 160));
  if (!Array.isArray(mf.shortcuts) || mf.shortcuts.length !== 3) throw new Error('手机 manifest 快捷方式应为 3 个');
  return { mobileHtml: true, swPrecacheMobile: true, shortcuts: mf.shortcuts.length };
});
run('离线单文件 HTML 构建', 'pnpm', ['run', 'build:single']);
run('Web Worker WASM + 单文件 file:// 冒烟测试', 'node', ['tests/ui-smoke.mjs']);
run('Web 深层 E2E（迁移/错题/模考/移动端/PWA 离线）', 'node', ['tests/deep-e2e.mjs']);
run('资源体系 v2 + 查重别名专项 E2E（7 讲导图/42 精卡/移动端双主题）', 'node', ['tests/v2-resources-e2e.mjs']);

// 6. Android APK 构建与静态验收
if (!SKIP_ANDROID) {
  run('Android 三 ABI APK 构建（debug + release）', 'bash', ['scripts/build-android.sh']);
  run('APK 签名/16KB 页对齐/权限/版本静态验收', 'node', ['scripts/verify-apk.mjs']);
}


// ---------- V5.1 功能衔接专项 ----------
assertCheck('V5.1 功能衔接专项 E2E（已做/未做状态 · 题目→知识直达 · 返回上下文）', () => {
  const r = spawnSync('node', ['tests/v51-e2e.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
  return { passed: true };
});

// ---------- V5.2 手机端网页专属专项 ----------
assertCheck('V5.2 手机端网页专属 E2E（专属壳 · 一题一屏滑动 · 安装卡片 · 右滑返回 · 机框预览 · 断网可用）', () => {
  const r = spawnSync('node', ['tests/v52-mobile-e2e.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 240000 });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
  return { passed: true };
});

// ---------- V5.0 专项 ----------
assertCheck('V5 契约单测（事件校验/聚合/路由映射/薄弱分）', () => {
  const r = spawnSync('node', ['tests/v5-contract.test.mjs'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
  return { passed: true };
});

// ---------- 2026 外观焕新专项 ----------
assertCheck('2026 外观焕新专项 E2E（三套配色/名言飘字/名言条/侧栏完全收纳与左缘拉出）', () => {
  const r = spawnSync('node', ['tests/appearance-2026-e2e.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
  return { passed: true };
});

// 放在所有专项检查之后统一结算，保证报告与总数包含 V5.x 专项
const pass = results.every(r => r.ok);
const report = { timestamp: new Date().toISOString(), skipAndroid: SKIP_ANDROID, pass, results };
fs.writeFileSync(path.join(ART, 'verify-all-report.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(ART, 'verify-all.log'), currentLog);

console.log(`\n========== V4.0 总验收：${pass ? '全部通过' : '存在失败项'}（${results.filter(r => r.ok).length}/${results.length}） ==========`);
process.exit(pass ? 0 : 1);

