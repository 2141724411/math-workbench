// 宋浩《高等数学》750 题（上册）导入：题干 / 答案解析均为原书高清切片图（WebP），
// 不重写 LaTeX，避免 OCR 误识破坏公式；选择题由答案区 OCR + 文本层双源校验得到答案字母，
// 其余题型（填空 / 解答 / 证明）在 750 题里统一走「对照解析自评」。
// 题目数据源：raw/SH750_META.json（由原书 PDF 按题号切图后生成，见仓库交付报告）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const META_PATH = path.join(__dirname, 'raw', 'SH750_META.json');
export const sh750Meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));

const pad = (n) => String(n).padStart(3, '0');

export const sh750Questions = sh750Meta.items.map((it) => {
  const id = `sh750-${pad(it.n)}`;
  const isChoice = it.type === 'choice';
  return {
    id,
    type: it.type,
    topic: it.topic,
    subject: 'calculus',
    kp: it.chapter,
    diff: it.diff,
    course: 'both',
    src: sh750Meta.source,
    sid: null,
    text: '',
    resourceIds: [],
    verification: '',
    ans: isChoice ? it.ans : null,
    ansText: null,
    q: '',
    opts: isChoice ? ['', '', '', ''] : [],
    exp: '',
    // 题干图 / 答案解析图：Inline 里新增的 img 节点，由前端 QuestionImage 懒加载分包渲染
    qAst: [{ t: 'img', src: it.stem, alt: `宋浩高数750 第${it.n}题 题干` }],
    expAst: [{ t: 'img', src: it.sol, alt: `第${it.n}题 答案与解析` }],
    ansAst: [],
    // 供构建期门禁核对分包清单
    sh750: { n: it.n, ch: it.ch, stem: it.stem, sol: it.sol, ansLetter: it.ansLetter || null }
  };
});


// ---------------- 原书知识精讲 → 并入现有高数自学课堂章节 ----------------
// 宋浩 7 章 → 现有高数自学课堂章节：1→ch1；2、3→ch2；4、5、6→ch3；7→ch8
const TARGET_CHAPTER = { 1: 'ch1', 2: 'ch2', 3: 'ch2', 4: 'ch3', 5: 'ch3', 6: 'ch3', 7: 'ch8' };
export const sh750KnowledgeSections = (() => {
  const groups = new Map();
  for (const k of sh750Meta.knowledge || []) {
    const gk = `${k.ch}-${k.secIdx}`;
    if (!groups.has(gk)) {
      groups.set(gk, {
        id: `sh750k-${k.ch}-${k.secIdx}`,
        targetChapter: TARGET_CHAPTER[k.ch],
        sourceChapter: k.ch,
        secIdx: k.secIdx,
        secTitle: k.secTitle,
        title: `宋浩750 · 第${k.ch}章 ${k.secTitle}`,
        why: `本节为宋浩《高等数学（上册）精选750题》第${k.ch}章「${k.secTitle}」的原书知识精讲扫描切片，按知识点分组整理，可配合对应题目一起复习。`,
        bookSlices: []
      });
    }
    groups.get(gk).bookSlices.push({ title: k.title, src: k.key });
  }
  return [...groups.values()].sort((a, b) => a.sourceChapter - b.sourceChapter || a.secIdx - b.secIdx);
})();
