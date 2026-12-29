// 线代 / 概率 7 套卷全卷全题导入（4 套线代期末模拟 + 23—24(1) 线代 A 卷 + 2 套概率综合测试）
// 题干与答案一律使用原卷切片图（WebP，随 sh750 分包体系 pack-10 懒加载），不重写 LaTeX，避免 OCR 误识破坏公式。
// 客观题：判断题以「正确 / 错误」两选项自动判分；选择题四个选项印在题干图里，按钮为 A—D，答案字母取自原卷答案页
// （A 卷取自答案页 OCR），判分走 choice 的 ans 下标。其余题型（填空 / 计算 / 证明 / 解答 / 应用）对照答案图自评。
// 数据源：raw/LQ_META.json（由 res-ws 切片脚本生成：题干 149 张 + 答案图 52 张，均登记在 public/sh750/packs/manifest.json）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const lqMeta = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw', 'LQ_META.json'), 'utf8'));

const KIND_CN = { judge: '判断题', choice: '选择题', fill: '填空题', calc: '计算题', proof: '证明题', solve: '解答题', apply: '应用题' };
const DIFF_BY_KIND = { judge: 1, choice: 1, fill: 2, calc: 2, proof: 3, solve: 3, apply: 2 };
const EXAM_BY_ID = new Map(lqMeta.exams.map(e => [e.id, e]));

const objNote = (it) => (it.kind === 'judge'
  ? `原卷答案：${it.ansLetter}（${it.ans === 0 ? '正确' : '错误'}）。原卷未附逐题解析，可回资料中心查看原卷与答案页。`
  : `原卷答案：${it.ansLetter}。原卷未附逐题解析，可回资料中心查看原卷与答案页。`);

export const lqQuestions = lqMeta.items.filter(it => it.id).map((it) => {
  const exam = EXAM_BY_ID.get(it.exam);
  const isChoice = it.type === 'choice';
  const kindCn = KIND_CN[it.kind] || '题';
  return {
    id: it.id,
    type: it.type,
    topic: it.topic,
    subject: it.subject,
    kp: it.kp,
    diff: DIFF_BY_KIND[it.kind] || 2,
    course: 'both',
    src: it.src,
    sid: null,
    text: '',
    resourceIds: it.resources,
    verification: '原卷与答案页核对',
    examId: it.exam,
    ans: isChoice ? it.ans : null,
    ansText: null,
    q: '',
    // 判断题：正确 / 错误 两选项（T→0、F→1）；选择题：四个空选项占位，题干图里印着 A—D 选项，按钮只负责判分
    opts: isChoice ? (it.kind === 'judge' ? ['正确', '错误'] : ['', '', '', '']) : [],
    exp: '',
    qAst: [{ t: 'img', src: it.stem, alt: `${exam.name} ${kindCn}第${it.no}题 题干` }],
    expAst: isChoice
      ? [{ t: 'text', v: objNote(it) }]
      : [{ t: 'img', src: it.sol, alt: `${exam.name} ${kindCn}第${it.no}题 参考答案` }],
    ansAst: [],
    lq: { exam: it.exam, kind: it.kind, no: it.no, stem: it.stem, sol: it.sol || null, solKind: it.solKind || null, ansLetter: it.ansLetter || null }
  };
});

export const lqExams = lqMeta.exams.map((e) => {
  const qids = lqMeta.items.filter(it => it.exam === e.id).sort((a, b) => a.seq - b.seq).map(it => it.id || it.reuse);
  return {
    id: e.id,
    subject: e.subject,
    name: `${e.name}（全卷）`,
    source: `${e.src} · 全卷全题 ${qids.length} 题（原卷题干图 + 答案图）`,
    resourceIds: e.resources,
    full: true,
    questionIds: qids
  };
});

// 供构建期门禁核对分包清单（题干图 + 答案图）
export const lqImgKeys = lqQuestions.flatMap(q => (q.lq.sol ? [[q.lq.stem, '题干图'], [q.lq.sol, '答案图']] : [[q.lq.stem, '题干图']]));
