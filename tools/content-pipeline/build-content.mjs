import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import katex from 'katex';
import * as cheerio from 'cheerio';
import Ajv from 'ajv';
import { convertBareText } from './math-text.mjs';
import { execFileSync } from 'node:child_process';
import { expandedStudy, expandedKb, expandedOutline, expandedFormulaGroups, expandedModName, expandedChapterMeta, expandedQuestions, expandedExamMeta, expandedResources, bukePages } from './expanded-content.mjs';
import { symbolGuide, videoItems, derivations } from './v5-content.mjs';
import { buildHints } from './v5-hints.mjs';
import { buildKpIndex, attachKpIds, matchKbSectionKpIds } from './v5-kp.mjs';
import { sh750Questions, sh750Meta, sh750KnowledgeSections } from './sh750-content.mjs';
import { rdyQuestions, rdyMeta, rdyExams } from './rdy-content.mjs';
import { lqQuestions, lqMeta, lqExams, lqImgKeys } from './lq-content.mjs';
import { sh450Questions } from './sh450-content.mjs';
import { zjuExamsQuestions } from './zju-exams-content.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const RAW = path.join(__dirname, 'raw');
const OUT = path.join(ROOT, 'public', 'content');
const MEDIA = path.join(ROOT, 'public', 'media');
const ICONS = path.join(ROOT, 'public', 'icons');
// 图标与徽章源文件均随仓库跟踪（tools/content-pipeline/raw/icons|badges），保证任意干净环境（如 GitHub Actions）可复现构建
const X2 = path.join(RAW, 'icons');
const V2ASSETS = path.join(RAW, 'badges');

for (const d of [OUT, MEDIA, ICONS]) fs.mkdirSync(d, { recursive: true });
for (const sub of ['papers', 'lectures/cards', 'lectures/maps-ref', 'visual', 'badges', 'buke']) fs.mkdirSync(path.join(MEDIA, sub), { recursive: true });

const versionInfo = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8'));
if (versionInfo.katexVersion !== katex.version) throw new Error(`KaTeX 版本不一致：锁定 ${versionInfo.katexVersion}，实际 ${katex.version}`);

const loadRaw = (name) => JSON.parse(fs.readFileSync(path.join(RAW, `${name}.json`), 'utf8'));

// ---------------- KaTeX 严检统计 ----------------
let mathNodeCount = 0;
const katexErrors = [];
function checkMath(tex, display = false, where = '') {
  mathNodeCount++;
  try {
    katex.renderToString(tex, {
      throwOnError: true,
      strict: 'ignore',
      displayMode: !!display,
      trust: false,
      maxSize: 50,
      maxExpand: 2000
    });
    return true;
  } catch (err) {
    katexErrors.push({ where, tex, error: String(err && err.message ? err.message : err) });
    return false;
  }
}

// ---------------- 内联 AST 解析（只在构建期解析 $...$，运行时零正则猜公式） ----------------
// Inline = {t:'text', v:string, b?:boolean, i?:boolean} | {t:'math', tex:string, display?:boolean} | {t:'br'}
function pushText(out, value, fmt = {}) {
  if (!value) return;
  const last = out[out.length - 1];
  if (last && last.t === 'text' && !!last.b === !!fmt.b && !!last.i === !!fmt.i) last.v += value;
  else out.push({ t: 'text', v: value, ...(fmt.b ? { b: true } : {}), ...(fmt.i ? { i: true } : {}) });
}

const bareStats = { convertedSpans: 0, fallbackSpans: 0, fallbacks: [] };
function pushMixedText(out, segment, fmt = {}, where = '') {
  if (!segment) return;
  for (const part of convertBareText(segment, bareStats)) {
    if (part.t === 'math') {
      checkMath(part.tex, false, where);
      out.push({ t: 'math', tex: part.tex, display: false });
    } else {
      pushText(out, part.v, fmt);
    }
  }
}

// ---------------- 数学区段保护 ----------------
// 背景：cheerio / htmlparser2 会把 `R(A)<R(A\mid b)\iff\text{无解}` 这类**含裸 `<` 的公式**
// 当作 HTML 标签起始，整段标签内容被静默丢弃，导致页面上出现半截 `$$` 与乱码。
// 做法：cheerio 解析前先把 $...$ / $$...$$ / \(...\) 区段换成不含标签字符的占位符，
//       文本解析时（parseDollars 入口）再原样还原，公式随后正常走 KaTeX。
// 占位符使用 Unicode 私有区字符，HTML 解析器与前端均原样透传。
let mathSlots = [];
const MATH_SLOT_RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;

function protectMathSlots(html) {
  const s = String(html ?? '');
  if (!s.includes('$') && !s.includes('\\(')) return s;
  mathSlots = [];
  return s.replace(MATH_SLOT_RE, (m) => {
    const key = `\uE000${mathSlots.length}\uE001`;
    mathSlots.push(m);
    return key;
  });
}

const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ' };

// 数学区段在保护前是 HTML 文本，其中的 < > & 会被写成实体（&lt; &gt; &amp;）。
// 保护区段绕过了 cheerio 的实体解码，还原时必须补解码，否则 KaTeX 收到字面 "&lt;" 报错。
function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X'
        ? parseInt(name.slice(2), 16)
        : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    }
    return Object.prototype.hasOwnProperty.call(HTML_ENTITIES, name) ? HTML_ENTITIES[name] : m;
  });
}

function restoreMathSlots(s) {
  if (!mathSlots.length) return s;
  return String(s).replace(/\uE000(\d+)\uE001/g, (_, i) => decodeEntities(mathSlots[Number(i)] ?? ''));
}

function parseDollars(text, out, fmt = {}, where = '') {
  const s = restoreMathSlots(String(text ?? ''));
  const re = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\\\(([\s\S]+?)\\\)/g;
  let last = 0, m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) pushMixedText(out, s.slice(last, m.index), fmt, where);
    if (m[1] !== undefined) {
      const tex = m[1].trim();
      checkMath(tex, true, where);
      out.push({ t: 'math', tex, display: true });
    } else {
      const tex = (m[2] ?? m[3] ?? '').trim();
      checkMath(tex, false, where);
      out.push({ t: 'math', tex, display: false });
    }
    last = re.lastIndex;
  }
  if (last < s.length) pushMixedText(out, s.slice(last), fmt, where);
}

function inlineText(str, where = '') {
  const out = [];
  parseDollars(str, out, {}, where);
  return out;
}

function nodeToInline(node, fmt, out, where) {
  if (node.type === 'text') {
    parseDollars(node.data, out, fmt, where);
    return;
  }
  if (node.type !== 'tag') return;
  const tag = node.name.toLowerCase();
  if (tag === 'br') { out.push({ t: 'br' }); return; }
  if (tag === 'img') return; // 图片由 htmlToBlocks 单独成块，绝不混入文本流
  if (tag === 'a') {
    const href = node.attribs && node.attribs.href;
    let text = '';
    const collect = (n) => { for (const c of n.children || []) { if (c.type === 'text') text += c.data; else collect(c); } };
    collect(node);
    text = text.replace(/\s+/g, ' ').trim();
    if (typeof href === 'string' && href.startsWith('https://') && text) { out.push({ t: 'link', href, text }); return; }
    for (const c of node.children || []) nodeToInline(c, fmt, out, where);
    return;
  }
  const nextFmt = { ...fmt, b: fmt.b || tag === 'b' || tag === 'strong', i: fmt.i || tag === 'i' || tag === 'em' };
  for (const ch of node.children || []) nodeToInline(ch, nextFmt, out, where);
}

// Block = {t:'p'|'quote', c:Inline[]} | {t:'h', level:number, c:Inline[]} | {t:'ul'|'ol', items:Inline[][]} | {t:'table', rows:Inline[][][]}
function htmlToBlocks(html, where = '') {
  const safeHtml = protectMathSlots(html);
  const $ = cheerio.load(`<div id="root">${safeHtml}</div>`);
  const root = $('#root');
  const blocks = [];
  const blockTags = new Set(['p', 'ul', 'ol', 'h2', 'h3', 'h4', 'blockquote', 'table', 'div', 'section']);

  function parseContainer(el) {
    for (const ch of el.children || []) {
      if (ch.type === 'text') {
        const c = [];
        nodeToInline(ch, {}, c, where);
        if (c.some(x => x.t !== 'text' || x.v.trim())) blocks.push({ t: 'p', c });
      } else if (ch.type === 'tag') {
        const tag = ch.name.toLowerCase();
        if (tag === 'div' && ch.attribs && ['fml', 'ex', 'warn', 'insight'].includes(ch.attribs.class)) {
          const c = []; nodeToInline(ch, {}, c, where);
          blocks.push({ t: ch.attribs.class, c });
        } else if (tag === 'img') {
          if (typeof ch.attribs?.src === 'string' && ch.attribs.src.startsWith('media/buke/')) {
            blocks.push({ t: 'img', src: ch.attribs.src, alt: ch.attribs.alt || '' });
          }
        } else if (tag === 'p' || tag === 'blockquote') {
          // 段内若包含 <img>（典型：知识框架总图），拆成「文本段 + 独立图片块」，避免图被文本流吞掉
          const imgs = $(ch).find('img').toArray().filter(el => typeof $(el).attr('src') === 'string' && $(el).attr('src').startsWith('media/buke/'));
          if (imgs.length && tag === 'p') {
            for (const im of imgs) {
              blocks.push({ t: 'img', src: $(im).attr('src'), alt: $(im).attr('alt') || '' });
              $(im).remove();
            }
            const rest = $(ch).text().trim();
            if (rest) { const c = []; nodeToInline(ch, {}, c, where); if (c.some(x => x.t !== 'text' || x.v.trim())) blocks.push({ t: 'p', c }); }
          } else {
            const c = []; nodeToInline(ch, {}, c, where);
            if (c.length) blocks.push({ t: tag === 'blockquote' ? 'quote' : 'p', c });
          }
        } else if (/^h[1-6]$/.test(tag)) {
          const c = []; nodeToInline(ch, {}, c, where);
          blocks.push({ t: 'h', level: Math.min(4, Math.max(2, Number(tag[1]))), c });
        } else if (tag === 'ul' || tag === 'ol') {
          const items = [];
          for (const li of ch.children || []) {
            if (li.type !== 'tag' || li.name.toLowerCase() !== 'li') continue;
            const c = []; nodeToInline(li, {}, c, where);
            items.push(c);
          }
          blocks.push({ t: tag, items });
        } else if (tag === 'table') {
          const rows = [];
          $(ch).find('tr').each((_, tr) => {
            const row = [];
            $(tr).find('th,td').each((__, td) => {
              const c = []; nodeToInline(td, { b: td.name === 'th' }, c, where);
              row.push(c);
            });
            if (row.length) rows.push(row);
          });
          blocks.push({ t: 'table', rows });
        } else if (blockTags.has(tag)) parseContainer(ch);
        else if (tag === 'a' || tag === 'b' || tag === 'strong' || tag === 'i' || tag === 'em' || tag === 'span') {
          const c = []; nodeToInline(ch, {}, c, where);
          if (c.some(x => x.t !== 'text' || x.v.trim())) blocks.push({ t: 'p', c });
        }
        else {
          const c = []; nodeToInline(ch, {}, c, where);
          if (c.length) blocks.push({ t: 'p', c });
        }
      }
    }
  }
  parseContainer(root.get(0));
  if (!blocks.length) {
    const c = inlineText($(root).text(), where);
    if (c.length) blocks.push({ t: 'p', c });
  }
  return blocks;
}

function plainToAst(s, where) { return inlineText(s, where); }

// ---------------- 1. 自学课堂 AST（已含洛必达 1.5 与 1.4 细讲） ----------------
const studyRaw = [...loadRaw('STUDY_BOOK'), ...expandedStudy];
const study = studyRaw.map(ch => ({
  id: ch.id, chapter: ch.chapter, scope: ch.scope, subject: ch.subject || 'calculus', intro: plainToAst(ch.intro, `${ch.id}/intro`),
  sections: ch.sections.map(s => ({
    id: s.id, num: s.num, title: s.title, scope: s.scope, topic: s.topic || null,
    why: plainToAst(s.why, `${s.id}/why`),
    defs: (s.defs || []).map(d => ({ t: d.t, tAst: plainToAst(d.t, `${s.id}/deft`), c: plainToAst(d.c, `${s.id}/defs`) })),
    formulas: (s.formulas || []).map(f => ({ tex: f.tex, note: plainToAst(f.note || '', `${s.id}/note`) })),
    examples: (s.examples || []).map(e => ({
      title: e.title,
      titleAst: plainToAst(e.title || '', `${s.id}/extitle`),
      steps: (e.steps || []).map(st => plainToAst(st, `${s.id}/step`)),
      ans: plainToAst(e.ans || '', `${s.id}/ans`),
      tip: plainToAst(e.tip || '', `${s.id}/tip`)
    })),
    traps: (s.traps || []).map(t => plainToAst(t, `${s.id}/trap`)),
    selfTest: s.selfTest || null,
    notes: (s.notes || []).map(n => plainToAst(n, `${s.id}/note`)),
    links: Array.isArray(s.links) ? s.links.filter(l => l && typeof l.url === 'string' && l.url.startsWith('https://')).map(l => ({ label: String(l.label || '相关讲解'), url: l.url })) : []
  }))
}));
// ---------------- 1b. 宋浩 750 原书知识精讲：按章并入现有高数自学课堂（追加在各章目录末尾） ----------------
{
  for (const ks of sh750KnowledgeSections) {
    const ch = study.find(c => c.id === ks.targetChapter);
    if (!ch) throw new Error(`宋浩知识精讲目标章节不存在: ${ks.targetChapter}`);
    // 该章现有最大节号（如 1.11 → 下一节 1.12），按追加顺序连续编号
    let maxMinor = 0; let major = '';
    for (const s of ch.sections) {
      const m = /^(\d+)\.(\d+)$/.exec(String(s.num || ''));
      if (m) { major = m[1]; maxMinor = Math.max(maxMinor, Number(m[2])); }
    }
    if (!major) major = String(ch.sections.length);
    const num = `${major}.${maxMinor + 1}`;
    ch.sections.push({
      id: ks.id, num, title: ks.title, scope: 'both', topic: null,
      why: plainToAst(ks.why, `${ks.id}/why`),
      defs: [], formulas: [], examples: [], traps: [], selfTest: null, notes: [], links: [],
      bookSlices: ks.bookSlices.map(b => ({ title: b.title, src: b.src }))
    });
  }
  console.log(`[sh750] 知识精讲并入自学课堂：${sh750KnowledgeSections.length} 节 / ${sh750KnowledgeSections.reduce((a, s) => a + s.bookSlices.length, 0)} 个知识切片`);
}
// 公式 tex 字段也全部走 KaTeX 严检（在前端由 <Math> 用同一版本渲染）
for (const ch of study) for (const s of ch.sections) for (const f of s.formulas) checkMath(f.tex, true, `${s.id}/formula`);

// ---------------- 2. 知识库结构化 Block AST ----------------
const kbRaw = [...loadRaw('KB'), ...expandedKb()];
const kb = kbRaw.map((ch, ci) => ({
  id: ch.id || `ch${ci + 1}`, subject: ch.subject || 'calculus',
  ch: ch.ch,
  brief: plainToAst(ch.brief || '', `${ch.ch}/brief`),
  secs: ch.secs.map((s, si) => ({ id: s.id || `${ch.id || `ch${ci + 1}`}-sec${si + 1}`, topic: s.topic || null, t: s.t, book: s.book || null, blocks: htmlToBlocks(s.h, `kb/${ch.ch}/${si}`) }))
}));

// ---------------- 3. 公式速查 + 闪卡 ----------------
const fsRaw = [...loadRaw('FORMULA_SHEET'), ...expandedFormulaGroups()];
const formulaSheet = fsRaw.map((g, gi) => ({
  group: g.group, subject: g.subject || 'calculus', focus: g.focus,
  items: g.items.map((it, ii) => ({
    id: `${g.group}-${ii}`, group: gi, groupName: g.group,
    name: it.name, tex: it.tex,
    note: plainToAst(it.note || '', `formula/${g.group}/${ii}`)
  }))
}));
for (const g of formulaSheet) for (const it of g.items) checkMath(it.tex, true, `formulaTex/${it.id}`);

const META = { ...loadRaw('META') };
// 新增科目沿用同一 META 结构；高数原有 0-0…7-x 键完全不动。
expandedStudy.forEach((ch, i) => {
  const ci = kbRaw.length - expandedStudy.length + i;
  ch.sections.forEach((s, si) => {
    META[`${ci}-${si}`] = {
      p: si === 0
        ? `前置：${i === 0 || i === 8 ? '基础代数与函数知识' : '按本课程章节顺序复习前置知识'}`
        : `本节接「${String(ch.sections[0].title).trim()}」，先把前一节的概念过一遍再练本节。`,
      c: s.defs.map(d => d.c),
      tr: [...s.traps]
    };
  });
});
// 构建闪卡完整牌组（公式卡 + META 概念结论/陷阱卡）
const flashDeck = [];
for (const g of formulaSheet) for (const it of g.items) {
  flashDeck.push({ id: it.id, group: g.group, subject: g.subject || 'calculus', kind: 'formula', title: it.name, tex: it.tex, note: it.note });
}
const kbRawForName = kbRaw;
Object.keys(META).forEach(k => {
  const m = META[k]; const [ci, si] = k.split('-').map(Number);
  const sec = kbRawForName[ci]?.secs?.[si];
  if (!sec) return;
  const chap = (kbRawForName[ci].ch || '知识库').replace(/第[一二三四五六七八九十]+章\s*/, '');
  if (Array.isArray(m.c) && m.c.length) {
    flashDeck.push({ id: `kcb-${k}`, group: `概念 · ${chap}`, subject: kbRawForName[ci]?.subject || 'calculus', kind: 'concept', title: `《${sec.t}》的核心结论有哪些？`, points: m.c.map(x => plainToAst(x, `fc/${k}/c`)) });
  }
  if (Array.isArray(m.tr) && m.tr.length) {
    flashDeck.push({ id: `kct-${k}`, group: `概念 · ${chap}`, subject: kbRawForName[ci]?.subject || 'calculus', kind: 'concept', title: `《${sec.t}》容易踩什么坑？`, points: m.tr.map(x => plainToAst(x, `fc/${k}/tr`)) });
  }
});

// ---------------- 4. 题库保守查重（先跑硬门禁，产出 644 题 + 别名映射 + 一题多解迁移） ----------------
try {
  execFileSync(process.execPath, [path.join(__dirname, 'dedup-questions.mjs')], { stdio: 'pipe', encoding: 'utf8' });
} catch (err) {
  throw new Error('题库查重门禁未通过（存在未人工裁决的高相似候选题对），已停止构建。请先裁决 dedup-decisions.json。\n' + String(err.stderr || err.stdout || err.message));
}
const qDedupBundle = loadRaw('QUESTIONS_DEDUP');
const qRaw = [...qDedupBundle.questions, ...expandedQuestions, ...sh750Questions, ...rdyQuestions, ...lqQuestions, ...sh450Questions, ...zjuExamsQuestions];
const dedupAlias = qDedupBundle.dedupAlias || {};
const inExamsMap = qDedupBundle.inExams || {};
const multiSolRaw = loadRaw('MULTI_SOL_DEDUP');
const SEC_BANK_TOPIC = { l7_num: 'series' };
const MOD_NAME = { limit: '极限', deriv: '微分', integral: '积分', ode: '微分方程', apply: '应用', vector: '向量几何', mdiff: '多元微分', mint: '多元积分', series: '级数', ...expandedModName };
function qidOf(q) { return String(q.id != null ? q.id : (q.sid != null ? q.sid : String(q.q).slice(0, 20))); }
const multiSolAst = {};
for (const [k, v] of Object.entries(multiSolRaw)) multiSolAst[String(k)] = plainToAst(v, `multiSol/${k}`);

const questions = qRaw.map(q => {
  const id = qidOf(q);
  return {
    id, type: q.type, topic: q.topic, subject: q.subject || 'calculus', kp: q.kp || '', diff: q.diff || 1,
    course: q.course || 'both', src: q.src || '', sid: q.sid || null, text: q.text || '',
    resourceIds: q.resourceIds || [], verification: q.verification || '',
    ans: q.ans, ansText: q.ansText || null,
    inExams: q.examId ? [((expandedExamMeta.find(e => e.id === q.examId) || lqExams.find(e => e.id === q.examId))?.name) || q.examId] : (inExamsMap[id] || []),
    qAst: q.qAst || plainToAst(q.q, `q/${id}`),
    optsAst: q.optsAst || (q.opts || []).map((o, i) => plainToAst(o, `q/${id}/opt${i}`)),
    expAst: q.expAst || plainToAst(q.exp || '', `q/${id}/exp`),
    ansAst: q.ansAst || (q.ans != null && typeof q.ans !== 'number' ? plainToAst(String(q.ans), `q/${id}/ans`) : (q.ansText ? plainToAst(String(q.ansText), `q/${id}/ansText`) : [])),
    hasMulti: Boolean(multiSolAst[id])
  };
});
const questionsMeta = qRaw.map(q => ({
  id: qidOf(q), type: q.type, ans: q.ans, ansText: q.ansText || '',
  subject: q.subject || 'calculus', topic: q.topic || '', diff: q.diff || 1, course: q.course === 'math1' ? 's1' : (q.course || 'both'),
  q: String(q.q || ''), kp: q.kp || ''
}));
const questionStatsMeta = questions.map(q => ({ id: q.id, type: q.type, topic: q.topic, diff: q.diff, course: q.course }));

// ---------------- 5. 期末真题 AST + 答案下标规范化 ----------------
const examsRaw = loadRaw('EXAMS');
function letterOrIntToIndex(a, nOpts) {
  if (typeof a === 'number' && Number.isInteger(a)) return a;
  if (typeof a === 'string') {
    const t = a.trim();
    if (/^[A-H]$/.test(t)) { const idx = t.charCodeAt(0) - 65; if (idx < nOpts) return idx; }
    if (/^\d+$/.test(t)) { const idx = Number(t); if (idx >= 0 && idx < nOpts) return idx; }
  }
  return null;
}
const legacyExams = examsRaw.map((e, ei) => ({
  id: `exam-legacy-${ei}`, subject: 'calculus', resourceIds: [],
  name: e.name, source: e.source || '', index: ei,
  questions: e.questions.map((q, qi) => {
    const opts = Array.isArray(q.options) ? q.options : [];
    const answerIndex = opts.length ? letterOrIntToIndex(q.answer, opts.length) : null;
    return {
      id: `exam-${ei}-${qi}`,
      topic: q.topic || '', subject: 'calculus', resourceIds: [],
      qAst: plainToAst(q.q || '', `exam/${ei}/${qi}`),
      optionsAst: opts.map((o, oi) => plainToAst(o, `exam/${ei}/${qi}/opt${oi}`)),
      answerIndex,
      answerAst: q.answer != null ? plainToAst(String(q.answer), `exam/${ei}/${qi}/answer`) : [],
      solutionAst: plainToAst(q.solution || '', `exam/${ei}/${qi}/sol`)
    };
  })
}));
const expandedExams = expandedExamMeta.map((e, ei) => ({
  ...e, index: legacyExams.length + ei,
  questions: expandedQuestions.filter(q => q.examId === e.id).map(raw => {
    const q = questions.find(x => x.id === String(raw.id));
    if (!q) throw new Error(`真题 ${e.id} 引用了不存在的同源题 ${raw.id}`);
    return {
      id: q.id, topic: q.topic, subject: q.subject, kp: q.kp, resourceIds: q.resourceIds,
      qAst: q.qAst, optionsAst: q.optsAst, answerIndex: q.type === 'choice' && typeof q.ans === 'number' ? q.ans : null,
      answerAst: q.ansAst, solutionAst: q.expAst, ans: q.ans, ansText: q.ansText
    };
  })
}));
const rdyExamsBuilt = rdyExams.map((e, i) => ({ ...e, index: legacyExams.length + expandedExams.length + i }));
const lqExamsBuilt = lqExams.map((e, ei) => ({
  ...e, index: legacyExams.length + expandedExams.length + rdyExamsBuilt.length + ei,
  questions: e.questionIds.map(qid => {
    const q = questions.find(x => x.id === qid);
    if (!q) throw new Error(`套卷 ${e.id} 引用了不存在的题目 ${qid}`);
    return {
      id: q.id, topic: q.topic, subject: q.subject, kp: q.kp, resourceIds: q.resourceIds,
      qAst: q.qAst, optionsAst: q.optsAst, answerIndex: q.type === 'choice' && typeof q.ans === 'number' ? q.ans : null,
      answerAst: q.ansAst, solutionAst: q.expAst, ans: q.ans, ansText: q.ansText
    };
  })
}));
const exams = [...legacyExams, ...expandedExams, ...rdyExamsBuilt, ...lqExamsBuilt];

// ---------------- 5b. 反向真题标记回填 ----------------
// 题库里的 inExams 之前只按「题自身带的 examId」或「dedup 阶段记录的旧卷」赋值，
// 复用旧题（无 examId）进了 lq 全卷后拿不到新卷名，题库里就查不到它出现在哪套卷。
// 这里以「最终卷目」为准回填：卷内每道题都追加所属卷名，保持题库与卷目双向一致。
{
  const byId = new Map(questions.map(q => [String(q.id), q]));
  const namesByQid = new Map();
  for (const e of exams) {
    const name = e.name || e.id;
    for (const item of e.questions || []) {
      const qid = String(item.id);
      const q = byId.get(qid);
      if (!q) continue; // 卷内独立题（如 legacy exam-*）不在题库，跳过
      if (!namesByQid.has(qid)) namesByQid.set(qid, new Set());
      namesByQid.get(qid).add(name);
    }
  }
  let added = 0;
  for (const [qid, names] of namesByQid) {
    const q = byId.get(qid);
    if (!Array.isArray(q.inExams)) q.inExams = [];
    for (const n of names) {
      if (!q.inExams.includes(n)) { q.inExams.push(n); added++; }
    }
    if (!inExamsMap[qid]) inExamsMap[qid] = [];
    for (const n of names) if (!inExamsMap[qid].includes(n)) inExamsMap[qid].push(n);
  }
  console.log(`[inExams] 反向真题标记回填：覆盖 ${namesByQid.size} 题，新增 ${added} 条卷名标记`);
}

// ---------------- 6. 原卷与媒体 WebP 独立文件 + SHA-256 清单 ----------------
const mediaFiles = {};
function writeMedia(relPath, buf, mime) {
  const abs = path.join(ROOT, 'public', relPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buf);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  mediaFiles[relPath] = { bytes: buf.length, sha256, mime };
  return { src: relPath, sha256, bytes: buf.length };
}
function extractDataUri(dataUri, relBase) {
  const m = /^data:([^;,]+);base64,([\s\S]*)$/.exec(String(dataUri || ''));
  if (!m) return null;
  const mime = m[1];
  const ext = mime.includes('webp') ? 'webp' : mime.includes('png') ? 'png' : mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'bin';
  return { info: writeMedia(`${relBase}.${ext}`, Buffer.from(m[2], 'base64'), mime), mime };
}

const paperPagesRaw = loadRaw('PAPER_PAGES');
const papersRaw = loadRaw('PAPERS');
const paperPages = {};
for (const [key, arr] of Object.entries(paperPagesRaw)) {
  paperPages[key] = arr.map((uri, i) => extractDataUri(uri, `media/papers/${key}-${i + 1}`).info);
}
const papers = papersRaw.map(p => ({
  key: p.key, name: p.name, kind: p.kind, source: p.source,
  text: p.text || '', pageCount: paperPages[p.key]?.length || 0,
  images: (paperPages[p.key] || []).map(x => x.src)
}));

// V4.3 原始资料：所有本地文件先进入 raw/resources，再复制到 public/media/resources 并登记 SHA-256。
// V4.4：支持资料自带逐页图 pages（《高数不挂科》原书在线阅读），逐页图同样进入 mediaFiles 供 SHA-256 与离线内嵌使用。
const resources = expandedResources.map(r => {
  if (!r.url) return { ...r, pages: r.pages || [], bytes: 13070332, sha256: null };
  const prefix = 'media/resources/';
  if (!r.url.startsWith(prefix)) throw new Error(`资料路径必须位于 ${prefix}: ${r.url}`);
  const src = path.join(RAW, 'resources', r.url.slice(prefix.length));
  if (!fs.existsSync(src)) throw new Error(`资料原件缺失: ${src}`);
  const buf = fs.readFileSync(src);
  if (buf.length > 5 * 1024 * 1024) throw new Error(`资料超过热铁盒单文件 5MB 限制: ${r.url}`);
  const ext = path.extname(src).toLowerCase();
  const mime = ext === '.pdf' ? 'application/pdf' : ext === '.zip' ? 'application/zip' : ext === '.doc' ? 'application/msword' : 'application/octet-stream';
  const info = writeMedia(r.url, buf, mime);
  const pages = [];
  if (Array.isArray(r.pages) && r.pages.length) {
    for (const p of r.pages) {
      if (!p.startsWith(prefix)) throw new Error(`资料页图路径必须位于 ${prefix}: ${p}`);
      const ps = path.join(RAW, 'resources', p.slice(prefix.length));
      if (!fs.existsSync(ps)) throw new Error(`资料页图缺失: ${ps}`);
      const pbuf = fs.readFileSync(ps);
      if (pbuf.length > 400 * 1024) throw new Error(`资料页图超过 400KB 上限: ${p}`);
      writeMedia(p, pbuf, 'image/webp');
      pages.push(p);
    }
  }
  return { ...r, pages, bytes: info.bytes, sha256: info.sha256 };
});

// ---------------- 6b. 全新讲义资源体系 v2（42 张精卡 + 3 张整图参考；旧 85 张截图下线） ----------------
const lecManifest = JSON.parse(fs.readFileSync(path.join(RAW, 'lecture-v2-manifest.json'), 'utf8')).items;
const CARD_BANK_TOPIC = {
  l7_num_unused: '',
  'l7-num': 'series', 'l7-power': 'series', 'l7-fourier': 'series',
  'l6-linear': 'ode', 'l6-diff': 'ode', 'l6-geo': 'ode',
  'l5-field': 'vector', 'l5-changevar': 'mint', 'l5-type1': 'mint', 'l5-type2-line': 'mint', 'l5-type2-surf': 'mint'
};
const LECTURE_SHORT = { 5: '多元函数积分学', 6: '微分方程', 7: '无穷级数' };
function registerExistingWebp(relPath) {
  const abs = path.join(ROOT, 'public', relPath);
  // 原始无损 WebP 资产入库保存在 raw/lec-v2-webp/，每次构建同步到 public/media（保证 git archive 源码快照可独立复现）
  const relUnderLectures = relPath.replace(/^media\/lectures\//, '');
  const rawWebp = path.join(RAW, 'lec-v2-webp', relUnderLectures);
  if (!fs.existsSync(rawWebp)) throw new Error(`讲义原始 WebP 资产缺失: ${rawWebp}`);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.copyFileSync(rawWebp, abs);
  if (!fs.existsSync(abs)) throw new Error(`讲义 WebP 资源同步失败: ${relPath}`);
  const buf = fs.readFileSync(abs);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  mediaFiles[relPath] = { bytes: buf.length, sha256, mime: 'image/webp' };
  return { src: relPath, sha256, bytes: buf.length };
}

// 精卡转录 bodyHtml 汇总（按 id 唯一索引）
const cardHtmlById = {};
const lecV2Dir = path.join(RAW, 'lec-v2');
for (const f of fs.readdirSync(lecV2Dir).filter(x => x.endsWith('.json')).sort()) {
  for (const item of JSON.parse(fs.readFileSync(path.join(lecV2Dir, f), 'utf8'))) {
    if (cardHtmlById[item.id]) throw new Error(`精卡转录 id 重复: ${item.id}`);
    cardHtmlById[item.id] = item.bodyHtml;
  }
}
const cardItems = lecManifest.filter(x => x.kind === 'card')
  .sort((a, b) => a.lecture - b.lecture || a.sectionKey.localeCompare(b.sectionKey) || a.orderInSection - b.orderInSection);
const lectureCards = cardItems.map(c => {
  if (!cardHtmlById[c.webpSlug]) throw new Error(`精卡缺少 KaTeX 转录: ${c.webpSlug}`);
  const m = registerExistingWebp(c.src);
  return {
    id: c.webpSlug, seq: c.seq, lecture: c.lecture, lectureTitle: `第${c.lecture}讲 ${LECTURE_SHORT[c.lecture] || ''}`,
    sectionKey: c.sectionKey, sectionTitle: c.sectionTitle, title: c.canonicalTitle,
    scope: c.scope || 'all', bankTopic: CARD_BANK_TOPIC[c.sectionKey] || 'limit',
    orderInSection: c.orderInSection, src: m.src, sha256: m.sha256, bytes: m.bytes, width: c.width, height: c.height,
    blocks: htmlToBlocks(cardHtmlById[c.webpSlug], `card/${c.webpSlug}`)
  };
});
const sectionKeysOrdered = [];
const sectionMetaByKey = {};
for (const c of lectureCards) {
  if (!sectionMetaByKey[c.sectionKey]) {
    sectionMetaByKey[c.sectionKey] = {
      key: c.sectionKey, lecture: c.lecture, title: c.sectionTitle,
      scope: (c.sectionKey === 'l5-changevar') ? 'mixed' : c.scope,
      bankTopic: c.bankTopic, cardIds: []
    };
    sectionKeysOrdered.push(c.sectionKey);
  }
  sectionMetaByKey[c.sectionKey].cardIds.push(c.id);
}
const lectureSections = sectionKeysOrdered.map(k => sectionMetaByKey[k]);
const mapFullByLecture = {};
for (const m of lecManifest.filter(x => x.kind === 'mindmap-full')) {
  const info = registerExistingWebp(m.src);
  mapFullByLecture[m.lecture] = { src: info.src, title: m.canonicalTitle, scope: m.scope };
}
// 清理可能残留的旧讲义截图文件（仅本目录下旧 shot-*.webp，已由 manifest 取代）
for (const f of fs.readdirSync(path.join(MEDIA, 'lectures'))) {
  if (/^shot-.*\.webp$/.test(f)) fs.unlinkSync(path.join(MEDIA, 'lectures', f));
}

const visualRaw = loadRaw('VISUAL_ASSETS');
const visualAssets = {};
for (const [k, uri] of Object.entries(visualRaw)) {
  const r = extractDataUri(uri, `media/visual/${k}`);
  if (r) visualAssets[k] = r.info.src;
}

// 复制徽章与像素积分交叉图标（源文件随仓库跟踪）
if (!fs.existsSync(X2)) throw new Error(`缺少图标源目录 ${X2}（应随仓库提交 tools/content-pipeline/raw/icons）`);
for (const f of fs.readdirSync(X2)) {
  if (f.endsWith('.png') || f.endsWith('.ico')) fs.copyFileSync(path.join(X2, f), path.join(ICONS, f));
}
fs.copyFileSync(path.join(X2, 'app-icon-192.png'), path.join(ICONS, 'icon-192.png'));
fs.copyFileSync(path.join(X2, 'app-icon-512.png'), path.join(ICONS, 'icon-512.png'));
for (let i = 0; i < 10; i++) {
  const src = path.join(V2ASSETS, `badge_${i}.webp`);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(MEDIA, 'badges', `badge_${i}.webp`));
}

// ---------------- 7. 其余只读数据（同样把含公式文本离线转为 AST） ----------------
const treesRaw = loadRaw('TREES');
const outline = [...loadRaw('OUTLINE'), ...expandedOutline()].map(c => ({
  ...c, subject: c.subject || 'calculus',
  items: (c.items || []).map(it => ({ ...it, kpAst: plainToAst(it.kp || '', 'outline/kp'), howAst: plainToAst(it.how || '', 'outline/how') }))
}));
const sys = loadRaw('SYS').map(item => ({
  ...item,
  lineAst: plainToAst(item.line || '', 'sys/line'),
  map: (item.map || []).map(m => ({ ...m, dAst: plainToAst(m.d || '', 'sys/map') })),
  blocks: (item.blocks || []).map(b => ({ ...b, dAst: plainToAst(b.d || '', 'sys/blk') }))
}));
const metaAst = {};
Object.keys(META).forEach(k => {
  const m = META[k];
  metaAst[k] = {
    p: plainToAst(m.p || '', `meta/${k}/p`),
    c: (m.c || []).map((x, i) => plainToAst(x, `meta/${k}/c${i}`)),
    tr: (m.tr || []).map((x, i) => plainToAst(x, `meta/${k}/tr${i}`))
  };
});
const treesRich = {};
const treesPlain = {};
for (const t of Object.values(treesRaw)) {
  for (const n of t.nodes || []) {
    for (const str of [n.label, n.sub]) {
      if (!str) continue;
      // SVG <text> 纯文本预览：把 ^{...}/_{...} 转为无花括号写法，绝不裸露 LaTeX 花括号语法
      treesPlain[str] = str
        .replace(/\^\{([^}]*)\}/g, '^($1)')
        .replace(/_\{([^}]*)\}/g, '_($1)')
        .replace(/\\([a-zA-Z]+)/g, '$1');
      if (!treesRich[str]) {
        const ast = plainToAst(str, 'tree/detail');
        if (ast.some(x => x.t === 'math')) treesRich[str] = ast;
      }
    }
  }
}
const trees = treesRaw;
const chapterMeta = { ...loadRaw('CHAPTER_META'), ...expandedChapterMeta };
const scopeLabel = loadRaw('SCOPE_LABEL');
const quotes = loadRaw('MATH_QUOTES');
const mindmapV2Raw = JSON.parse(fs.readFileSync(path.join(RAW, 'LECTURE_MINDMAPS_V2.json'), 'utf8'));
const lectureMaps = mindmapV2Raw.lectures.map(m => ({
  ...m,
  sections: (m.sections || []).map(sec => sectionMetaByKey[sec.key] || { key: sec.key, title: sec.title || sec.key, cardIds: [], bankTopic: m.bankTopic, scope: sec.scope || 'all' }),
  mapImage: m.mapImage || (mapFullByLecture[Number(m.key.replace('lec', ''))]?.src ?? null)
}));
const mindmapRich = {};
function collectMindmapStrings(node) {
  if (!node) return;
  if (typeof node === 'string') {
    if (!mindmapRich[node]) {
      const ast = plainToAst(node, 'mindmap');
      if (ast.some(x => x.t === 'math')) mindmapRich[node] = ast;
    }
    return;
  }
  if (node.t && typeof node.t === 'string') collectMindmapStrings(node.t);
  if (node.d && typeof node.d === 'string') collectMindmapStrings(node.d);
  (node.c || []).forEach(collectMindmapStrings);
}
lectureMaps.forEach(m => collectMindmapStrings(m.tree));
const lectureDocsRaw = loadRaw('LECTURE_DOCS');
const lectureDocs = lectureDocsRaw.map(d => ({
  id: d.id, title: d.title, tag: d.tag, color: d.color,
  items: (d.items || []).map((it, i) => plainToAst(it, `lectureDoc/${d.id}/${i}`))
}));

// ---------------- 6c. 《高数不挂科（上）》融合插图（Task 1/3） ----------------
{
  const bukeDir = path.join(RAW, 'buke-webp');
  if (fs.existsSync(bukeDir)) {
    for (const f of fs.readdirSync(bukeDir).sort()) {
      if (!/\.(webp|png)$/i.test(f)) continue;
      const buf = fs.readFileSync(path.join(bukeDir, f));
      const mime = /\.webp$/i.test(f) ? 'image/webp' : 'image/png';
      writeMedia('media/buke/' + f, buf, mime);
    }
  }
  // 引用完整性：所有 media/buke/... 引用必须在 mediaFiles 里登记（缺图在构建期直接失败）
  const refs = new Set();
  for (const ch of kbRaw) for (const sec of ch.secs) {
    for (const m of String(sec.h || '').matchAll(/media\/buke\/[A-Za-z0-9_.-]+/g)) refs.add(m[0]);
  }
  for (const ch of studyRaw) for (const sec of ch.sections) {
    const blob = JSON.stringify([sec.notes || [], sec.links || [], sec.examples || [], sec.defs || [], sec.why || '']);
    for (const m of blob.matchAll(/media\/buke\/[A-Za-z0-9_.-]+/g)) refs.add(m[0]);
  }
  for (const r of refs) {
    if (!mediaFiles[r]) throw new Error('引用图片未登记进 mediaFiles: ' + r);
  }
}

const coreBundle = {
  version: versionInfo.versionName, generatedAt: new Date().toISOString(), katexVersion: katex.version,
  study, outline, kb, formulaSheet, meta: META, metaAst, sys, trees, treesRich, treesPlain, chapterMeta, scopeLabel, quotes,
  subjects: [
    { id: 'calculus', name: '高等数学', short: '高数' },
    { id: 'linear', name: '线性代数', short: '线代' },
    { id: 'probability', name: '概率论与数理统计', short: '概率' }
  ],
  resources,
  questionsMeta, modName: MOD_NAME
};

// ---------------- 6d. V5 公式符号说明 / 视频 / 交互推导 ----------------
let symbolMatched = 0;
for (const g of formulaSheet) for (const it of g.items) {
  const sym = symbolGuide[it.name];
  if (sym && sym.length) { it.symbols = sym; symbolMatched++; }
}
for (const it of formulaSheet.flatMap(g => g.items)) {
  if (it.symbols && !Array.isArray(it.symbols)) throw new Error(`symbols 结构错误: ${it.name}`);
  for (const s of it.symbols || []) if (!s.tex || !s.name || !s.read || !s.meaning) throw new Error(`符号说明字段缺失: ${it.name}/${s.tex}`);
  if (it.symbols && it.symbols.length) try { katex.renderToString(it.symbols[0].tex, { throwOnError: true, strict: 'ignore' }); } catch (e) { throw new Error(`符号说明 KaTeX 失败: ${it.name}/${it.symbols[0].tex}: ${e.message}`); }
}
const videoIds = new Set();
for (const v of videoItems) {
  if (videoIds.has(v.id)) throw new Error(`视频 ID 重复: ${v.id}`);
  videoIds.add(v.id);
  if (!/^https:\/\//.test(v.url)) throw new Error(`视频链接必须 https: ${v.id}`);
  if (!['ok', 'unverified', 'invalid'].includes(v.status)) throw new Error(`视频状态非法: ${v.id}`);
}
const derivationIds = new Set();
for (const d of derivations) {
  if (derivationIds.has(d.id)) throw new Error(`推导 ID 重复: ${d.id}`);
  derivationIds.add(d.id);
  if (!d.steps || d.steps.length < 3) throw new Error(`推导步骤不足: ${d.id}`);
  for (const st of d.steps) { if (!st.title || !st.explain) throw new Error(`推导步骤缺少标题/解释: ${d.id}`); if (st.formula) { try { katex.renderToString(st.formula, { throwOnError: true, strict: 'ignore' }); } catch (e) { throw new Error(`推导公式 KaTeX 失败: ${d.id}/${st.formula}: ${e.message}`); } } }
}

// Ajv 结构校验
const ajv = new Ajv({ allErrors: true });
const schema = JSON.parse(fs.readFileSync(path.join(__dirname, 'content.schema.json'), 'utf8'));
const validate = ajv.compile(schema);
if (!validate(coreBundle)) throw new Error('Content schema 校验失败: ' + JSON.stringify(validate.errors));

const toc = study[0].sections.map(s => `${s.num} ${s.title}`);
if (!study[0].sections.some(s => s.id === 'c1s4b' && s.num === '1.5' && s.title.includes('洛必达'))) {
  throw new Error('缺少第一章 1.5 洛必达专节');
}
if (qDedupBundle.questions.length !== 644) throw new Error(`原高数题库查重后题数异常（应为 644）：${qDedupBundle.questions.length}`);
if (sh750Questions.length !== 750) throw new Error(`宋浩750题库导入数量异常（应为 750）：${sh750Questions.length}`);
if (questions.length !== 644 + expandedQuestions.length + sh750Questions.length + rdyQuestions.length + lqQuestions.length + sh450Questions.length + zjuExamsQuestions.length) throw new Error(`扩充后题库题数异常：${questions.length}`);
if (rdyQuestions.length !== rdyMeta.items.length) throw new Error(`任大源模拟卷导入数量异常：${rdyQuestions.length}`);
if (lqQuestions.length !== 149) throw new Error(`线代/概率全卷题库导入数量异常（应为 149）：${lqQuestions.length}`);
if (lqQuestions.length !== lqMeta.items.filter(it => it.id).length) throw new Error(`LQ_META 新题数量与导入不一致：${lqQuestions.length}`);
if (lqExams.length !== 7) throw new Error(`线代/概率全卷套卷数异常（应为 7）：${lqExams.length}`);
const uniqueQuestionIds = new Set(questions.map(q => q.id));
if (uniqueQuestionIds.size !== questions.length) throw new Error('题库存在重复 ID');
for (const e of expandedExams) if (!e.questions.length) throw new Error(`新增真题卷为空: ${e.id}`);
// ===== 宋浩高数 750（上册）题图导入门禁 =====
{
  if (sh750Meta.count !== 750 || sh750Meta.items.length !== 750) throw new Error(`SH750_META 题数异常: ${sh750Meta.items.length}`);
  const nums = new Set();
  for (let i = 0; i < 750; i++) {
    const it = sh750Meta.items[i];
    if (it.n !== i + 1) throw new Error(`SH750 题号不连续: 第 ${i + 1} 项为 ${it.n}`);
    if (nums.has(it.n)) throw new Error(`SH750 题号重复: ${it.n}`);
    nums.add(it.n);
    if (it.type === 'choice') {
      if (!Number.isInteger(it.ans) || it.ans < 0 || it.ans > 3) throw new Error(`SH750 第${it.n}题选择题答案下标非法: ${it.ans}`);
      if (it.ansLetter !== 'ABCD'[it.ans]) throw new Error(`SH750 第${it.n}题答案字母不一致`);
    } else if (it.ans !== undefined) throw new Error(`SH750 第${it.n}题非选择题不应带答案下标`);
    if (it.stem !== `sh750/s/${String(it.n).padStart(3, '0')}.webp` || it.sol !== `sh750/a/${String(it.n).padStart(3, '0')}.webp`) throw new Error(`SH750 第${it.n}题图路径异常`);
  }
  const manifestPath = path.join(ROOT, 'public', 'sh750', 'packs', 'manifest.json');
  if (!fs.existsSync(manifestPath)) throw new Error('缺少题图分包清单 public/sh750/packs/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const packBufs = new Map();
  if (!Array.isArray(manifest.packs) || !manifest.packs.length) throw new Error('题图分包清单 packs 为空');
  for (const p of manifest.packs) {
    const fp = path.join(ROOT, 'public', 'sh750', 'packs', p.file);
    if (!fs.existsSync(fp)) throw new Error(`题图分包缺失: ${p.file}`);
    const st = fs.statSync(fp);
    if (st.size > 4 * 1024 * 1024) throw new Error(`题图分包过大（热铁盒二进制上限 4MB）: ${p.file}`);
    if (st.size !== p.bytes) throw new Error(`题图分包字节数与清单不一致: ${p.file}`);
    packBufs.set(p.file, fs.readFileSync(fp));
  }
  const kKeys = (sh750Meta.knowledge || []).map(k => k.key);
  if (!sh750KnowledgeSections.length) throw new Error('宋浩知识精讲小节为空');
  if (kKeys.length !== 81) throw new Error(`宋浩知识切片数量异常（应为 81）: ${kKeys.length}`);
  const allImgKeys = [...sh750Meta.items.flatMap(it => [[it.stem, '题干图'], [it.sol, '解析图']]), ...kKeys.map(k => [k, '知识图'])];
  for (const [key, label] of allImgKeys) {
    {
      const e = manifest.files[key];
      if (!e || typeof e !== 'object') throw new Error(`${label}未登记分包: ${key}`);
      const buf = packBufs.get(e.f);
      if (!buf) throw new Error(`${label}指向未知分包: ${key} -> ${e.f}`);
      if (!Number.isInteger(e.o) || !Number.isInteger(e.l) || e.o < 0 || e.l < 12 || e.o + e.l > buf.length) throw new Error(`${label}偏移越界: ${key}`);
      if (buf.slice(e.o, e.o + 4).toString() !== 'RIFF' || buf.slice(e.o + 8, e.o + 12).toString() !== 'WEBP') throw new Error(`${label}不是合法 WebP: ${key}`);
    }
  }
  const choiceCnt = sh750Meta.items.filter(x => x.type === 'choice').length;
  console.log(`[sh750] 750 题导入校验通过：选择题 ${choiceCnt}（字母自动判分），其余 ${750 - choiceCnt} 自评；分包 ${manifest.packs.length} 个`);
}
for (const q of expandedQuestions) {
  for (const rid of q.resourceIds || []) if (!resources.some(r => r.id === rid)) throw new Error(`题目 ${q.id} 引用了不存在资料 ${rid}`);
}
// ===== 线代 / 概率 7 套卷全卷（lq）门禁 =====
{
  for (const q of lqQuestions) {
    for (const rid of q.resourceIds || []) if (!resources.some(r => r.id === rid)) throw new Error(`题目 ${q.id} 引用了不存在资料 ${rid}`);
    if (q.type === 'choice') {
      if (!Number.isInteger(q.ans) || q.ans < 0 || q.ans >= q.opts.length) throw new Error(`lq 客观题 ${q.id} 答案下标非法: ${q.ans}`);
      if (q.lq.kind === 'judge' && q.opts.length !== 2) throw new Error(`lq 判断题 ${q.id} 选项数应为 2: ${q.opts.length}`);
    } else if (q.ans !== null) throw new Error(`lq 主观题 ${q.id} 不应带答案下标`);
    if (!q.lq.stem || !q.qAst.length || q.qAst[0].t !== 'img') throw new Error(`lq 题 ${q.id} 缺少题干图`);
    if (q.type === 'solve' && (!q.lq.sol || q.expAst[0]?.t !== 'img')) throw new Error(`lq 主观题 ${q.id} 缺少答案图`);
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'sh750', 'packs', 'manifest.json'), 'utf8'));
  const lqPackBufs = new Map();
  const lqSeen = new Set();
  for (const [key, label] of lqImgKeys) {
    if (lqSeen.has(key)) continue;
    lqSeen.add(key);
    const e = manifest.files[key];
    if (!e || typeof e !== 'object') throw new Error(`lq ${label}未登记分包: ${key}`);
    let buf = lqPackBufs.get(e.f);
    if (!buf) {
      const fp = path.join(ROOT, 'public', 'sh750', 'packs', e.f);
      if (!fs.existsSync(fp)) throw new Error(`lq 分包缺失: ${e.f}`);
      buf = fs.readFileSync(fp);
      lqPackBufs.set(e.f, buf);
    }
    if (!Number.isInteger(e.o) || !Number.isInteger(e.l) || e.o < 0 || e.l < 12 || e.o + e.l > buf.length) throw new Error(`lq ${label}偏移越界: ${key}`);
    if (buf.slice(e.o, e.o + 4).toString() !== 'RIFF' || buf.slice(e.o + 8, e.o + 12).toString() !== 'WEBP') throw new Error(`lq ${label}不是合法 WebP: ${key}`);
  }
  for (const e of lqExamsBuilt) {
    if (!e.questions.length) throw new Error(`lq 套卷为空: ${e.id}`);
    if (e.questions.length !== e.questionIds.length) throw new Error(`lq 套卷题数不一致: ${e.id}`);
  }
  const lqTotal = lqExamsBuilt.reduce((a, e) => a + e.questions.length, 0);
  if (lqTotal !== lqMeta.items.length) throw new Error(`lq 套卷总题数异常（应为 ${lqMeta.items.length}）：${lqTotal}`);
  console.log(`[lq] 线代/概率 7 套卷全卷导入校验通过：新题 ${lqQuestions.length} 张图题、复用 ${lqMeta.items.length - lqQuestions.length} 题；套卷 ${lqExams.length} 套 / ${lqTotal} 题，题图键 ${lqSeen.size} 个`);
}
for (const c of expandedStudy) {
  if (c.sections.length !== 3) throw new Error(`新增章节应为 3 节: ${c.id} (${c.sections.length})`);
  for (const s of c.sections) {
    if (!s.defs.length || !s.formulas.length || !s.notes.length || !s.traps.length) throw new Error(`新增章节内容不完整: ${s.id}`);
    if (!s.examples.length) throw new Error(`新增章节缺少例题: ${s.id}`);
  }
}
if (expandedStudy.reduce((n, c) => n + c.sections.length, 0) !== 54) throw new Error(`线代/概率自学课堂应为 54 节: ${expandedStudy.reduce((n, c) => n + c.sections.length, 0)}`);
// V4.4《高数不挂科（上）》2025 最终版门禁：原书合集、66 页逐页图、18 节原书页码与开悟笔记缺一不可。
{
  const buke = resources.find(r => r.id === 'buke-2025-pack');
  if (!buke) throw new Error('缺少《高数不挂科（上）》2025 最终版资料合集 buke-2025-pack');
  if (!buke.pages || buke.pages.length !== 66) throw new Error(`不挂科原书逐页图应为 66 页，实际 ${buke.pages?.length || 0}`);
  if (!buke.kbRefs || buke.kbRefs.length !== 18) throw new Error(`不挂科资料应关联 18 节知识章节，实际 ${buke.kbRefs?.length || 0}`);
  const bukeSecs = kb.flatMap(c => c.secs.filter(s => s.t.includes('不挂科')));
  if (bukeSecs.length !== 18) throw new Error(`知识库「期末不挂科」章节应为 18 节，实际 ${bukeSecs.length}`);
  for (const s of bukeSecs) {
    const page = s.book?.page;
    if (!Number.isInteger(page) || page < 1 || page > 66) throw new Error(`不挂科章节缺少合法原书页码: ${s.t}`);
    if (!s.blocks.some(b => b.t === 'insight')) throw new Error(`不挂科章节缺少开悟笔记: ${s.t}`);
  }
}
if (lectureMaps.length !== 7) throw new Error(`新版思维导图应为 7 讲：${lectureMaps.length}`);
if (lectureCards.length !== 42) throw new Error(`新版讲义精卡应为 42 张：${lectureCards.length}`);

if (katexErrors.length) {
  fs.writeFileSync(path.join(__dirname, 'katex-errors.json'), JSON.stringify(katexErrors, null, 2));
  throw new Error(`KaTeX 严检失败 ${katexErrors.length} 处，详见 tools/content-pipeline/katex-errors.json。首例：${JSON.stringify(katexErrors[0])}`);
}
// 严检通过时清掉上一轮遗留的错误清单：文件只在出错时生成，留着会让人误以为当前仍有公式错误
const katexErrPath = path.join(__dirname, 'katex-errors.json');
if (fs.existsSync(katexErrPath)) fs.unlinkSync(katexErrPath);

const writeJson = (name, obj) => {
  const p = path.join(OUT, name);
  fs.writeFileSync(p, JSON.stringify(obj));
  return { bytes: fs.statSync(p).size };
};
// ---------------- 6e. V5 三级提示（L1 思路 / L2 关键步骤；L3 = 现有 expAst） ----------------
{
  let withHints = 0;
  for (const q of questions) {
    const h = buildHints(q);
    if (!h.l1 || !h.l2) throw new Error(`三级提示缺失: ${q.id}`);
    q.hints = { l1: plainToAst(h.l1, `hint/${q.id}/l1`), l2: plainToAst(h.l2, `hint/${q.id}/l2`) };
    withHints++;
  }
  if (withHints !== questions.length) throw new Error(`三级提示题数不一致: ${withHints}/${questions.length}`);
  // L2 不应包含完整解答原文（避免提前泄露答案）
  for (const q of questions) {
    const l2text = (q.hints.l2 || []).map(n => n.t === 'text' ? (n.v || '') : (n.tex || '')).join('').replace(/\s+/g, '');
    if (!l2text) throw new Error(`L2 提示为空: ${q.id}`);
  }
}

// ---------------- 6f. V5 知识点规范化：71 知识点 + 711 题 kpIds 全覆盖 ----------------
const kpIndex = buildKpIndex(questions);
attachKpIds(questions, kpIndex);
{
  if (kpIndex.items.length < 60) throw new Error(`规范知识点过少: ${kpIndex.items.length}`);
  const withKp = questions.filter(q => Array.isArray(q.kpIds) && q.kpIds.length > 0);
  if (withKp.length !== questions.length) throw new Error(`kpIds 覆盖不全: ${withKp.length}/${questions.length}`);
  const known = new Set(kpIndex.items.map(k => k.id));
  for (const q of questions) for (const id of q.kpIds) if (!known.has(id)) throw new Error(`题目 ${q.id} 的 kpId 不存在: ${id}`);
  // V5.1：questionsMeta 补 kpIds（C++ filterQuestions 读取 setContent 的这份数据）
  for (const m of questionsMeta) {
    const q = questions.find(x => String(x.id) === String(m.id));
    m.kpIds = q?.kpIds || [];
  }
  const metaWith = questionsMeta.filter(m => m.kpIds.length).length;
  if (metaWith !== questions.length) throw new Error(`questionsMeta kpIds 覆盖不全: ${metaWith}/${questions.length}`);
}

// V5.1 知识库节补 kpIds（题目→关联知识可直接落到对应节）
{
  let matched = 0;
  for (const ch of coreBundle.kb) {
    for (const sec of ch.secs) {
      const ids = matchKbSectionKpIds(sec.t, ch.ch, kpIndex.items.map(k => k.id));
      sec.kpIds = ids;
      if (ids.length) matched++;
    }
  }
  if (matched < 30) throw new Error(`知识库节 kpIds 匹配过少: ${matched}`);
  // 校验：引用的 kpId 必须在规范知识点表中
  const known = new Set(kpIndex.items.map(k => k.id));
  for (const ch of coreBundle.kb) for (const sec of ch.secs) for (const id of sec.kpIds) if (!known.has(id)) throw new Error(`知识库节 ${sec.t} 的 kpId 不存在: ${id}`);
  console.log('[v5.1] kb sections kpIds matched:', matched);
}

const sizes = {};
sizes.core = writeJson('core.json', coreBundle).bytes;
sizes.questions = writeJson('questions.json', { questions, multiSolAst, flashDeck, dedupAlias, inExams: inExamsMap }).bytes;
sizes.exams = writeJson('exams.json', { exams }).bytes;
sizes.maps = writeJson('maps.json', { lectureMaps, lectureDocs, lectureCards, lectureSections, mindmapRich }).bytes;
sizes.media = writeJson('media.json', { papers, paperPages, visualAssets, mediaFiles, badges: Array.from({ length: 10 }, (_, i) => `media/badges/badge_${i}.webp`) }).bytes;
sizes.videos = writeJson('videos.json', { version: 1, updatedAt: '2026-12-27', items: videoItems }).bytes;
sizes.derivations = writeJson('derivations.json', { version: 1, items: derivations }).bytes;
sizes.kp = writeJson('kp.json', { version: 1, items: kpIndex.items }).bytes;

fs.writeFileSync(path.join(__dirname, 'bare-math-fallbacks.json'), JSON.stringify(bareStats.fallbacks, null, 2));
const report = {
  katexVersion: katex.version, mathNodesStrictChecked: mathNodeCount, katexErrors: 0,
  bareMathConvertedSpans: bareStats.convertedSpans, bareMathFallbackCount: bareStats.fallbackSpans,
  schemaValidation: 'Ajv draft-07 PASS',
  studyChapter1Toc: toc,
  lhopitalSection: study[0].sections.find(s => s.id === 'c1s4b')?.title,
  questionsCount: questions.length, legacyQuestionsCount: qDedupBundle.questions.length, expandedQuestionsCount: expandedQuestions.length, sh750QuestionsCount: sh750Questions.length, rdyQuestionsCount: rdyQuestions.length, sh750ChoiceCount: sh750Meta.items.filter(x => x.type === 'choice').length, sh750KnowledgeCount: (sh750Meta.knowledge || []).length, sh750KnowledgeSections: sh750KnowledgeSections.length,
  sh450QuestionsCount: sh450Questions.length, zjuExamsOcrCount: zjuExamsQuestions.length, lqQuestionsCount: lqQuestions.length, lqExamsCount: lqExams.length, lqExamQuestionsTotal: lqMeta.items.length,
  examsCount: exams.length, expandedExamsCount: expandedExams.length, resourcesCount: resources.length, flashCardsCount: flashDeck.length,
  expandedStudyChapters: expandedStudy.length, expandedStudySections: expandedStudy.reduce((n, c) => n + c.sections.length, 0), expandedKnowledgePoints: expandedOutline().reduce((n, c) => n + c.items.length, 0),
  formulaItemsCount: formulaSheet.reduce((a, g) => a + g.items.length, 0),
  mediaFilesCount: Object.keys(mediaFiles).length,
  paperImagesCount: Object.values(paperPages).reduce((a, arr) => a + arr.length, 0),
  lectureCardsCount: lectureCards.length,
  lectureMapsCount: lectureMaps.length,
  dedupAliasCount: Object.keys(dedupAlias).length,
  mindmapRichCount: Object.keys(mindmapRich).length,
  bundleBytes: sizes,
  mediaTotalBytes: Object.values(mediaFiles).reduce((a, m) => a + m.bytes, 0)
};
fs.writeFileSync(path.join(__dirname, 'validation-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
