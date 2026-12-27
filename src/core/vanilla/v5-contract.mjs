// V5 云端学习事件契约（Django 与热铁盒云函数共用，无第三方依赖）
// 统一响应：成功 {ok:true,data,meta}；失败 {ok:false,error:{code,message,details?}}
export const ERROR_CODES = ['AUTH_REQUIRED', 'CSRF_INVALID', 'VALIDATION_FAILED', 'NOT_FOUND', 'CONFLICT', 'RATE_LIMITED', 'PAYLOAD_TOO_LARGE', 'INTERNAL'];
export const MAX_BATCH = 50;
export const MAX_EVENT_BYTES = 2048;

export function ok(data, meta = {}) { return { ok: true, data, meta }; }
export function fail(code, message, details) {
  return { ok: false, error: { code, message, ...(details ? { details } : {}) } };
}

const isEventId = (v) => typeof v === 'string' && /^[A-Za-z0-9._:#-]{3,64}$/.test(v);
const isTimeLike = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** 校验一条作答事件；返回 {ok:true,ev} 或 {ok:false,message} */
export function validateAttemptEvent(ev) {
  if (!ev || typeof ev !== 'object') return { ok: false, message: '事件必须是对象' };
  if (!isEventId(ev.clientEventId)) return { ok: false, message: 'clientEventId 不合法' };
  if (typeof ev.questionId !== 'string' || !ev.questionId || ev.questionId.length > 64) return { ok: false, message: 'questionId 不合法' };
  if (typeof ev.isCorrect !== 'boolean') return { ok: false, message: 'isCorrect 必须是布尔值' };
  if (ev.elapsedMs != null && (typeof ev.elapsedMs !== 'number' || ev.elapsedMs < 0 || ev.elapsedMs > 86400000)) return { ok: false, message: 'elapsedMs 超出范围' };
  if (ev.hintLevel != null && (!Number.isInteger(ev.hintLevel) || ev.hintLevel < 0 || ev.hintLevel > 3)) return { ok: false, message: 'hintLevel 只能是 0–3' };
  if (ev.occurredAt != null && !isTimeLike(ev.occurredAt)) return { ok: false, message: 'occurredAt 不是合法时间' };
  if (JSON.stringify(ev).length > MAX_EVENT_BYTES) return { ok: false, message: '单条事件过大' };
  return { ok: true, ev };
}

export function validateHintEvent(ev) {
  if (!ev || typeof ev !== 'object') return { ok: false, message: '事件必须是对象' };
  if (!isEventId(ev.clientEventId)) return { ok: false, message: 'clientEventId 不合法' };
  if (typeof ev.questionId !== 'string' || !ev.questionId) return { ok: false, message: 'questionId 不合法' };
  if (!Number.isInteger(ev.level) || ev.level < 1 || ev.level > 3) return { ok: false, message: 'level 只能是 1–3' };
  return { ok: true, ev };
}

export function validateActivityEvent(ev) {
  if (!ev || typeof ev !== 'object') return { ok: false, message: '事件必须是对象' };
  if (typeof ev.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(ev.day)) return { ok: false, message: 'day 格式应为 YYYY-MM-DD' };
  if (typeof ev.seconds !== 'number' || ev.seconds < 0 || ev.seconds > 300) return { ok: false, message: 'seconds 应在 0–300 之间' };
  if (ev.clientEventId != null && !isEventId(ev.clientEventId)) return { ok: false, message: 'clientEventId 不合法' };
  return { ok: true, ev };
}

/** 校验批量 outbox 负载 */
export function validateOutbox(payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.items)) return { ok: false, message: '缺少 items 数组' };
  if (payload.items.length > MAX_BATCH) return { ok: false, message: `一次最多 ${MAX_BATCH} 条` };
  const out = [];
  for (const item of payload.items) {
    if (!item || typeof item !== 'object') return { ok: false, message: '条目必须是对象' };
    const kind = item.kind;
    if (kind === 'attempt') { const r = validateAttemptEvent(item.payload); if (!r.ok) return r; out.push({ kind, payload: r.ev }); }
    else if (kind === 'hint') { const r = validateHintEvent(item.payload); if (!r.ok) return r; out.push({ kind, payload: r.ev }); }
    else if (kind === 'activity') { const r = validateActivityEvent(item.payload); if (!r.ok) return r; out.push({ kind, payload: r.ev }); }
    else return { ok: false, message: `未知事件类型: ${kind}` };
  }
  return { ok: true, items: out };
}

/** 由事件聚合每日统计（幂等：同一 clientEventId 只计一次） */
export function aggregateDaily(events) {
  const daily = {};
  for (const e of events) {
    const day = String(e.occurredAt || '').slice(0, 10);
    if (!day) continue;
    const d = daily[day] || (daily[day] = { attempts: 0, correct: 0, hints: 0, seconds: 0 });
    if (e.kind === 'attempt') { d.attempts++; if (e.payload.isCorrect) d.correct++; }
    else if (e.kind === 'hint') d.hints++;
    else if (e.kind === 'activity') d.seconds += Number(e.payload.seconds) || 0;
  }
  return daily;
}

/** 薄弱点排序（与前端 recommend.ts 同一公式的轻量版，供服务端推荐/分析接口使用） */
export function weaknessScore({ attempts = 0, correct = 0, activeWrong = 0, daysSinceLast = 0, weight = 0.03 }) {
  if (attempts === 0 && activeWrong === 0) return 0;
  const acc = attempts ? correct / attempts : 0;
  return Math.min(1, 0.40 * (1 - acc) + 0.25 * Math.min(1, activeWrong / 3) + 0.15 * Math.min(1, daysSinceLast / 7) + 0.10 * (1 - acc) + 0.10 * Math.min(1, weight * 10));
}
