/**
 * V5 薄弱点评分与推荐（规则可解释，离线/在线共用；不训练模型）。
 * 输入：事件表（attempts/dailyStats）+ 旧状态（records/wrong/mastered），输出薄弱点排序与推荐题。
 */
export interface AttemptLike {
  questionId: string;
  kp?: string;
  kpIds?: string[];
  isCorrect: boolean;
  elapsedMs?: number | null;
  hintLevel?: number;
  occurredAt: string;
}
export interface KpNodeLike { id: string; subject: string; name: string; topic: string; weight?: number; summary?: string }
export interface QuestionLike { id: string; kp: string; kpIds?: string[]; topic: string; subject?: string; diff: number; type: string; qAst: any[]; ans?: any }

export interface KpStat {
  kpId: string; kpName: string; subject: string; topic: string;
  attempts: number; correct: number; accuracy: number;
  activeWrong: number; lastAt: number | null; daysSince: number | null;
  hintTrend: number; // 平均提示层级
  need: number; // 0–1 综合需求分
  reasons: string[];
}

const DAY = 86400000;
const now = () => Date.now();

export function computeKpStats(attempts: AttemptLike[], kps: KpNodeLike[], activeWrongIds: string[], qById: Map<string, QuestionLike>): KpStat[] {
  const byKp: Record<string, AttemptLike[]> = {};
  for (const a of attempts) {
    const kpIds = a.kpIds && a.kpIds.length ? a.kpIds : (qById.get(a.questionId)?.kpIds || []);
    for (const k of kpIds) (byKp[k] = byKp[k] || []).push(a);
  }
  const wrongByKp: Record<string, number> = {};
  for (const w of activeWrongIds) {
    const q = qById.get(w);
    for (const k of q?.kpIds || []) wrongByKp[k] = (wrongByKp[k] || 0) + 1;
  }
  const out: KpStat[] = [];
  for (const kp of kps) {
    const list = byKp[kp.id] || [];
    const total = list.length;
    const correct = list.filter(a => a.isCorrect).length;
    const last = list.length ? Math.max(...list.map(a => Date.parse(a.occurredAt) || 0)) : null;
    const daysSince = last ? Math.max(0, (now() - last) / DAY) : null;
    const hintAvg = total ? list.reduce((s, a) => s + (a.hintLevel || 0), 0) / total : 0;
    const activeWrong = wrongByKp[kp.id] || 0;
    const acc = total ? correct / total : 0;
    const need = total === 0 && activeWrong === 0
      ? 0
      : 0.40 * (1 - acc) + 0.25 * Math.min(1, activeWrong / 3) + 0.15 * Math.min(1, (daysSince ?? 0) / 7) + 0.10 * (1 - acc) + 0.10 * (kp.weight || 0.03) * 10;
    const reasons: string[] = [];
    if (total) reasons.push(`最近 ${total} 次练对 ${correct} 次（正确率 ${Math.round(acc * 100)}%）`);
    if (activeWrong) reasons.push(`错题本里还有 ${activeWrong} 题`);
    if (hintAvg >= 1) reasons.push(`平均用到第 ${hintAvg.toFixed(1)} 级提示`);
    if (total === 0 && activeWrong === 0) reasons.push('还没练过');
    out.push({ kpId: kp.id, kpName: kp.name, subject: kp.subject, topic: kp.topic, attempts: total, correct, accuracy: acc, activeWrong, lastAt: last, daysSince, hintTrend: hintAvg, need: total > 0 || activeWrong > 0 ? Math.min(1, need) : 0, reasons });
  }
  return out.sort((a, b) => b.need - a.need || b.activeWrong - a.activeWrong);
}

export interface Recommendation { question: QuestionLike; kpId: string; kpName: string; score: number; reasonCode: string; reasonText: string; evidence: Record<string, any> }

export function recommendQuestions(
  stats: KpStat[],
  questions: QuestionLike[],
  attemptedIds: Set<string>,
  activeWrongIds: Set<string>,
  limit = 5
): Recommendation[] {
  const out: Recommendation[] = [];
  const seen = new Set<string>();
  const pushQ = (q: QuestionLike, kpId: string, code: string, text: string, evidence: Record<string, any>, score: number) => {
    if (seen.has(q.id) || out.length >= limit) return;
    seen.add(q.id);
    out.push({ question: q, kpId, kpName: stats.find(s => s.kpId === kpId)?.kpName || kpId, score, reasonCode: code, reasonText: text, evidence });
  };
  // 1) 最弱 3 个知识点 → 未做过的题（基础优先）
  for (const s of stats.filter(x => x.need > 0.15).slice(0, 3)) {
    const pool = questions.filter(q => (q.kpIds || []).includes(s.kpId) && !attemptedIds.has(q.id)).sort((a, b) => a.diff - b.diff);
    if (pool[0]) pushQ(pool[0], s.kpId, 'WEAK_KP', `「${s.kpName}」${s.attempts ? `近 ${s.attempts} 次练对 ${s.correct} 次` : '还没练过'}${s.activeWrong ? `、错题本还有 ${s.activeWrong} 题` : ''}，是当前最该补的前 3 个知识点`, { attempts: s.attempts, correct: s.correct, activeWrong: s.activeWrong }, s.need);
  }
  // 2) 错题到期复习（本次简化：活跃错题优先）
  for (const id of activeWrongIds) {
    const q = questions.find(x => x.id === id);
    if (!q) continue;
    const kpId = (q.kpIds || [])[0] || '';
    pushQ(q, kpId, 'OVERDUE_REVIEW', `这道题还在错题本里，重做一遍巩固（错题重做）`, { wrong: true }, 0.9);
    if (out.length >= limit) break;
  }
  // 3) 已练过但正确率仍偏低的知识点 → 变式题
  for (const s of stats.filter(x => x.attempts >= 2 && x.accuracy < 1).slice(0, 3)) {
    const pool = questions.filter(q => (q.kpIds || []).includes(s.kpId) && !seen.has(q.id)).sort((a, b) => a.diff - b.diff);
    if (pool[0]) pushQ(pool[0], s.kpId, 'WEAK_KP_NEXT', `「${s.kpName}」正确率只有 ${Math.round(s.accuracy * 100)}%，再练一道同知识点的题`, { attempts: s.attempts, correct: s.correct }, s.need);
  }
  return out.slice(0, limit);
}

export function dailySeries(daily: { day: string; seconds: number; attempts: number; correct: number; hints: number }[], days = 7): { day: string; attempts: number; correct: number; accurate: boolean; seconds: number }[] {
  const out: { day: string; attempts: number; correct: number; accurate: boolean; seconds: number }[] = [];
  const map = new Map(daily.map(d => [d.day, d]));
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * DAY);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const v = map.get(key);
    out.push({ day: key, attempts: v?.attempts || 0, correct: v?.correct || 0, accurate: !!(v && v.attempts), seconds: v?.seconds || 0 });
  }
  return out;
}
