/**
 * 题库离线查重与审计脚本（幂等）
 * - 原始 raw/QUESTIONS.json 永不修改；产出 raw/QUESTIONS_DEDUP.json 与 dedup-report.json 供 build-content.mjs 使用。
 * - 三级策略：所有高相似候选对（同题型且题干归一化编辑相似度 ≥ 0.88）必须在 dedup-decisions.json 中有明确裁决
 *   （列入 merges 合并 或 reviewKept 保留），否则脚本报错退出（退出码 2），确保绝不漏审、绝不盲删变式题。
 * - 合并时保护解析质量（优先保留更完整解析，必要时把等价题面/勘误注记补入保留题 exp），
 *   迁移 MULTI_SOL 中被删题的一题多解，并记录跨库 EXAMS 同源标记 inExams（不删改 EXAMS）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAW = path.join(__dirname, 'raw');

const questionsRaw = JSON.parse(fs.readFileSync(path.join(RAW, 'QUESTIONS.json'), 'utf8'));
const examsRaw = JSON.parse(fs.readFileSync(path.join(RAW, 'EXAMS.json'), 'utf8'));
const multiSolRaw = JSON.parse(fs.readFileSync(path.join(RAW, 'MULTI_SOL.json'), 'utf8'));
const decisions = JSON.parse(fs.readFileSync(path.join(__dirname, 'dedup-decisions.json'), 'utf8'));

const qidOf = (q) => String(q.id != null ? q.id : (q.sid != null ? q.sid : String(q.q).slice(0, 20)));

// ---------- LaTeX / 题干归一化 ----------
function canonicalText(s) {
  return String(s ?? '')
    .replace(/\\(?:dfrac|tfrac)/g, '\\frac')
    .replace(/\\left|\\right|\\,|\\!|\\;|\\quad|\\qquad/g, '')
    .replace(/\\operatorname\{([a-zA-Z]+)\}/g, '$1')
    .replace(/\$/g, '')
    .replace(/\\underline\{\\qquad\}|_{2,}|_{_+}|_{2}|＿{2,}|_{1,}/g, '<BLANK>')
    .replace(/_{2,}|＿+/g, '<BLANK>')
    .replace(/[（(][\s　]*[）)]/g, '<BLANK>')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1)/($2)')
    .replace(/[，。．.、；;：:（）()\[\]【】！!？?「」“”"'，、—－…·]/g, '')
    .replace(/\s+/g, '');
}
function normOpts(opts) {
  return (Array.isArray(opts) ? opts : []).map(o => canonicalText(o)).filter(Boolean);
}
function canonAnswerForChoice(q) {
  if (q.type === 'choice' && typeof q.ans === 'number' && Array.isArray(q.opts) && q.opts[q.ans] !== undefined) {
    return canonicalText(q.opts[q.ans]);
  }
  return canonicalText(q.ansText ?? q.ans ?? '');
}

// ---------- Levenshtein 编辑相似度（带长度快速通道） ----------
function levenshtein(a, b) {
  if (a === b) return 0;
  const n = a.length, m = b.length;
  if (!n) return m;
  if (!m) return n;
  let prev = new Array(m + 1), cur = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m];
}
function levSim(a, b) {
  const ml = Math.max(a.length, b.length);
  if (!ml) return 1;
  if (Math.min(a.length, b.length) / ml < 0.72) return 0;
  return 1 - levenshtein(a, b) / ml;
}

// ---------- 已裁决集合索引 ----------
const reviewedPairs = new Map(); // pairKey(sorted) -> { type: 'merge'|'keep', detail }
const mergesByRemove = new Map();
const keepIdsInMerges = new Set();

for (const m of decisions.merges) {
  const rid = String(m.remove), kid = String(m.keep);
  mergesByRemove.set(rid, m);
  keepIdsInMerges.add(kid);
  const key = [rid, kid].sort().join('|');
  reviewedPairs.set(key, { type: 'merge', remove: rid, keep: kid });
}
for (const g of decisions.reviewKept) {
  const ids = g.ids.map(String);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const key = [ids[i], ids[j]].sort().join('|');
      if (!reviewedPairs.has(key)) reviewedPairs.set(key, { type: 'keep', reason: g.reason, group: ids });
    }
  }
}

// 校验 merges 自洽：remove 与 keep 均存在、无 remove 同时作为 keep（防链式）
const byId = new Map(questionsRaw.map(q => [qidOf(q), q]));
for (const [rid, m] of mergesByRemove) {
  if (!byId.has(rid)) throw new Error(`dedup-decisions 中 remove id 不存在: ${rid}`);
  if (!byId.has(String(m.keep))) throw new Error(`dedup-decisions 中 keep id 不存在: ${m.keep}`);
  if (keepIdsInMerges.has(rid)) throw new Error(`dedup-decisions 出现链式/循环映射，需展平后再配置: ${rid} 既被删又是保留目标`);
}
const removedSet = new Set([...mergesByRemove.keys()]);

// ---------- 全库高相似候选扫描（O(N²) 过滤） ----------
const items = questionsRaw.map(q => {
  const qn = canonicalText(q.q);
  const on = normOpts(q.opts);
  return { q, id: qidOf(q), qn, on, onSetKey: [...on].sort().join('||'), ansKey: q.type === 'choice' ? canonAnswerForChoice(q) : canonicalText(q.ansText ?? q.ans ?? '') };
});

const unreviewedCandidates = [];
let candidateTotal = 0;

for (let i = 0; i < items.length; i++) {
  for (let j = i + 1; j < items.length; j++) {
    const A = items[i], B = items[j];
    if (A.q.type !== B.q.type) continue;
    if (A.qn.length < 6 || B.qn.length < 6) continue;
    const minL = Math.min(A.qn.length, B.qn.length), maxL = Math.max(A.qn.length, B.qn.length);
    if (minL / maxL < 0.72) continue;
    const sameStem = A.qn === B.qn;
    const sim = sameStem ? 1 : levSim(A.qn, B.qn);
    // 或者选项集合高度一致（针对题干只写「下列说法正确的是」而选项才是核心的题）
    // 选项集合相同的噪音极大（如 0/1/2、连续/间断通用选项），仅凭选项一致不作候选；由 sameStem 或题干高相似 sim>=0.85 捕获
    if (!sameStem && sim < 0.85) continue;
    candidateTotal++;
    const key = [A.id, B.id].sort().join('|');
    if (reviewedPairs.has(key)) continue;
    unreviewedCandidates.push({
      pair: [A.id, B.id],
      types: A.q.type,
      similarity: Number(sim.toFixed(3)),
      stemIdentical: sameStem,
      optsIdenticalSet: A.on.length >= 2 && A.onSetKey === B.onSetKey,
      ansIdentical: A.ansKey === B.ansKey,
      qA: A.q.q, qB: B.q.q,
      optsA: A.q.opts || [], optsB: B.q.opts || []
    });
  }
}

if (unreviewedCandidates.length > 0) {
  const report = { status: 'BLOCKED_UNREVIEWED_CANDIDATES', candidateTotal, unreviewedCount: unreviewedCandidates.length, unreviewedCandidates };
  fs.writeFileSync(path.join(__dirname, 'dedup-report.json'), JSON.stringify(report, null, 2));
  console.error(`[dedup] 发现 ${unreviewedCandidates.length} 组未在 dedup-decisions.json 中裁决的高相似候选题对，已拒绝产出题库（绝不盲删）：`);
  for (const c of unreviewedCandidates) {
    console.error(`  - [sim=${c.similarity}, 同干=${c.stemIdentical}, 选项集同=${c.optsIdenticalSet}, 答案同=${c.ansIdentical}] ${c.pair.join(' <-> ')}`);
    console.error(`      A: ${c.qA} | opts=${JSON.stringify(c.optsA.slice(0,4))}`);
    if (!c.stemIdentical) console.error(`      B: ${c.qB}`);
    else console.error(`      B: <同题干> | opts=${JSON.stringify(c.optsB.slice(0,4))}`);
  }
  process.exit(2);
}

// ---------- 执行合并（原始题保持原 id 不重编号） ----------
const questionsOut = [];
const mergeNotesApplied = [];
for (const q of questionsRaw) {
  const id = qidOf(q);
  if (removedSet.has(id)) continue;
  const copy = { ...q };
  // 若本 keepId 吸收了若干被删题，按配置追加说明、迁移来源
  const absorbed = decisions.merges.filter(m => String(m.keep) === id);
  if (absorbed.length) {
    const extraSrcs = absorbed.map(m => byId.get(String(m.remove))?.src).filter(Boolean);
    if (extraSrcs.length && !String(copy.src || '').includes(extraSrcs[0])) {
      copy.mergedSources = Array.from(new Set([copy.src || '原题库', ...extraSrcs]));
    }
    const notesToAdd = absorbed.map(m => m.appendNote).filter(Boolean);
    if (notesToAdd.length) {
      copy.exp = String(copy.exp || '');
      for (const n of notesToAdd) if (!copy.exp.includes(n)) copy.exp += `\n【查重合并附注】${n}`;
      mergeNotesApplied.push({ keep: id, notes: notesToAdd });
    }
    // 若被删题解析显著更完整且非简单差异，记录（本期人工裁决已选最优解析）
    for (const m of absorbed) {
      const old = byId.get(String(m.remove));
      if (m.keepExpPolicy === 'keep') {
        copy.expOriginalFrom = id;
      } else if (m.keepExpPolicy === 'useRemove' && old?.exp) {
        copy.exp = old.exp;
      }
    }
  }
  questionsOut.push(copy);
}

// ---------- 迁移 multiSol（被删题的一题多解迁移到保留题，不覆盖已有更优解法二则并列追加） ----------
const multiSolOut = { ...multiSolRaw };
const multiSolMigrated = [];
for (const m of decisions.merges) {
  const rid = String(m.remove), kid = String(m.keep);
  if (multiSolOut[rid]) {
    const sol = multiSolOut[rid];
    if (!multiSolOut[kid]) {
      multiSolOut[kid] = sol;
      multiSolMigrated.push({ from: rid, to: kid, mode: 'attached' });
    } else if (multiSolOut[kid] !== sol) {
      // 保留题已有一题多解：把被删题的补充解法并入同一条文本，避免覆盖丢失
      const cleanSol = String(sol).replace(/^\s*解法二[：:]?\s*/, '');
      multiSolOut[kid] = `${multiSolOut[kid]}\n【同源题补充解法】${cleanSol}`;
      multiSolMigrated.push({ from: rid, to: kid, mode: 'combined' });
    }
    delete multiSolOut[rid];
  }
}

// ---------- 跨库同源标记 inExams（只标记题库，不删改 EXAMS） ----------
const examNormList = [];
for (const e of examsRaw) {
  for (const q of e.questions || []) {
    const qn = canonicalText(q.q);
    if (qn.length >= 8) examNormList.push({ name: e.name, qn });
  }
}
const inExamsMap = {};
let inExamsTagged = 0;
for (const q of questionsOut) {
  const id = qidOf(q);
  const qn = canonicalText(q.q);
  const hits = Array.from(new Set(examNormList.filter(e => e.qn === qn).map(e => e.name)));
  if (hits.length) { inExamsMap[id] = hits; inExamsTagged++; }
}

// ---------- dedupAlias 输出（字符串键到字符串键，供 C++ Engine 使用） ----------
const dedupAlias = {};
for (const m of decisions.merges) dedupAlias[String(m.remove)] = String(m.keep);

const report = {
  status: 'PASS',
  policy: decisions.policy,
  originalCount: questionsRaw.length,
  removedCount: removedSet.size,
  finalCount: questionsOut.length,
  candidateTotal,
  unreviewedCount: 0,
  merges: decisions.merges.map(m => ({
    remove: m.remove, keep: m.keep, rule: m.rule, reason: m.reason,
    srcRemoved: byId.get(String(m.remove))?.src || '', srcKept: byId.get(String(m.keep))?.src || ''
  })),
  mergeNotesApplied,
  multiSolMigrated,
  reviewKept: decisions.reviewKept,
  inExamsTaggedCount: inExamsTagged,
  dedupAlias
};

fs.writeFileSync(path.join(__dirname, 'dedup-report.json'), JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(RAW, 'QUESTIONS_DEDUP.json'), JSON.stringify({ questions: questionsOut, dedupAlias, inExams: inExamsMap }, null, 0));
fs.writeFileSync(path.join(RAW, 'MULTI_SOL_DEDUP.json'), JSON.stringify(multiSolOut));

console.log(JSON.stringify({
  status: report.status,
  originalCount: report.originalCount,
  removedCount: report.removedCount,
  finalCount: report.finalCount,
  candidateTotal: report.candidateTotal,
  multiSolMigrated: report.multiSolMigrated,
  inExamsTaggedCount: report.inExamsTaggedCount,
  reviewKeptGroups: report.reviewKept.length
}, null, 2));
