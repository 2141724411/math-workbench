// 浙江大学《高等数学》期末 A 卷 OCR LaTeX 精校转写（2026.3 起入库）
// 来源：用户提供 3 份浙江大学课程号 821T0100 期末 A 卷（22-23 / 23-24 / 24-25，均为含微积分、线代、概率的综合卷）。
// 原始共 35 道大题；按“有问题直接不要”规则剔除 22-23 第 1 题（实参数多根歧义）与 23-24 第 6 题第(2)问（非初等 Fresnel 积分），
// 23-24 第 6 题仅保留自洽的第 (1) 问，故入库 34 道主观题（solve + ans:null，自评对照 SymPy 核验解析）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rawItems = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw', 'ZJU_EXAMS_OCR.json'), 'utf8'));
if (rawItems.length !== 34) throw new Error(`ZJU OCR 导入题数异常（应为 34）：${rawItems.length}`);

export const zjuExamsQuestions = rawItems.map((it) => {
  if (it.type !== 'solve' || it.ans !== null) throw new Error(`ZJU OCR 应全部为主观自评题：${it.id}`);
  if (!['calculus', 'linear', 'probability'].includes(it.subject)) throw new Error(`ZJU OCR subject 非法：${it.id}`);
  return {
    id: String(it.id),
    type: 'solve',
    topic: it.topic,
    subject: it.subject,
    kp: it.kp || '',
    diff: it.diff || 2,
    course: it.course || 'both',
    src: String(it.src),
    resourceIds: Array.isArray(it.resourceIds) ? it.resourceIds : [],
    q: String(it.q || ''),
    opts: [],
    ans: null,
    exp: String(it.exp || ''),
  };
});
