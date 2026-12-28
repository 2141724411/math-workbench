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
