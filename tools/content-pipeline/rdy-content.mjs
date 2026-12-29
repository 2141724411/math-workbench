// 任大源《高等数学习题集（上）》模拟卷导入（第一批：半期模拟试卷（一），30 题）
// 原书为扫描版、无参考答案；题面一律使用原书 300dpi 切片图（WebP，随 sh750 分包体系加载），
// 不重写 LaTeX，避免 OCR 误识破坏公式。全部题目走「自评」，解析留空并在卡片内注明。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const rdyMeta = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw', 'RDY_META.json'), 'utf8'));

const NOTE = '原书未附参考答案，本题未配参考解析；请在纸上作答后对照教材自行演算，并在卡片内自评。';

export const rdyQuestions = rdyMeta.items.map((it) => ({
  id: `rdy-${it.id}`,
  type: it.type,
  topic: it.topic,
  subject: 'calculus',
  kp: it.kp,
  diff: it.diff,
  course: 'both',
  src: rdyMeta.source,
  sid: null,
  text: '',
  resourceIds: [],
  verification: '',
  ans: null,
  ansText: null,
  q: '',
  opts: [],
  exp: '',
  qAst: [{ t: 'img', src: it.stem, alt: `任大源习题集 半期（一）第${it.no}题 题干` }],
  expAst: [{ t: 'text', v: NOTE }],
  ansAst: [],
  rdy: { exam: it.exam, no: it.no, kind: it.kind, stem: it.stem }
}));

export const rdyExams = rdyMeta.exams.map((e) => ({
  ...e,
  subject: 'calculus',
  resourceIds: [],
  questions: rdyMeta.items.filter(it => it.exam === e.id.replace('exam-rdy-', '')).map(it => ({
    id: `rdy-${it.id}`,
    topic: it.topic,
    subject: 'calculus',
    kp: it.kp,
    resourceIds: [],
    qAst: [{ t: 'img', src: it.stem, alt: `半期（一）第${it.no}题 题干` }],
    optionsAst: [],
    answerIndex: null,
    answerAst: [],
    solutionAst: [{ t: 'text', v: NOTE }],
    ans: null,
    ansText: null
  }))
}));
