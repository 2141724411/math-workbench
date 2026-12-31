// 宋浩线性代数 450 题 · OCR LaTeX 纯文本精校来源（2026.2 起入库）
// 仅包含第 1—163 题批次中通过 KaTeX 严检与选项完整性门禁的 159 题（#34、#70、#71、#79 公式损坏已剔除）。
// 不含任何原书扫描图片：题干/选项/解析均为文本 + $...$ LaTeX，由 plainToAst 转公式节点并走 KaTeX 严格编译。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rawItems = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw', 'SH450_QUESTIONS.json'), 'utf8'));
if (rawItems.length !== 159) throw new Error(`SH450 导入题数异常（应为 159）：${rawItems.length}`);

export const sh450Questions = rawItems.map((it) => {
  const isChoice = it.type === 'choice';
  if (isChoice && (it.opts.length !== 4 || !Number.isInteger(it.ans) || it.ans < 0 || it.ans > 3)) {
    throw new Error(`SH450 选择题字段非法：${it.id}`);
  }
  if (!isChoice && it.ans !== null) throw new Error(`SH450 主观题不应带答案下标：${it.id}`);
  return {
    id: String(it.id),
    type: isChoice ? 'choice' : 'solve',
    topic: it.topic,
    subject: 'linear',
    kp: it.kp || '',
    diff: it.diff || 1,
    course: it.course || 'both',
    src: '宋浩线代450',
    q: String(it.q || ''),
    opts: isChoice ? it.opts.map(String) : [],
    ans: isChoice ? it.ans : null,
    exp: String(it.exp || ''),
  };
});
