// V5 契约与推荐逻辑单测（纯函数，零依赖）
import assert from 'node:assert/strict';
import { validateAttemptEvent, validateHintEvent, validateActivityEvent, validateOutbox, aggregateDaily, weaknessScore } from '../src/core/vanilla/v5-contract.mjs';
import { resolveRoute, hubOfView, tabOfView } from '../src/core/vanilla/v5-route.mjs';

let passed = 0;
function t(name, fn) { try { fn(); passed++; console.log('  PASS', name); } catch (e) { console.error('  FAIL', name, '\n   ', e.message); process.exitCode = 1; } }

t('合法作答事件通过校验', () => assert.equal(validateAttemptEvent({ clientEventId: 'evt-1', questionId: '1', isCorrect: true, elapsedMs: 100, hintLevel: 2, occurredAt: new Date().toISOString() }).ok, true));
t('非法 hintLevel 被拒', () => assert.equal(validateAttemptEvent({ clientEventId: 'evt-1', questionId: '1', isCorrect: true, hintLevel: 9 }).ok, false));
t('hint level 只能是 1–3', () => { assert.equal(validateHintEvent({ clientEventId: 'hint-1', questionId: '1', level: 2 }).ok, true); assert.equal(validateHintEvent({ clientEventId: 'hint-1', questionId: '1', level: 4 }).ok, false); });
t('activity seconds 超出范围被拒', () => { assert.equal(validateActivityEvent({ day: '2026-12-27', seconds: 30 }).ok, true); assert.equal(validateActivityEvent({ day: '2026-12-27', seconds: 999 }).ok, false); });
t('outbox 批量上限 50 条', () => { const items = Array.from({ length: 51 }, () => ({ kind: 'activity', payload: { day: '2026-12-27', seconds: 1 } })); assert.equal(validateOutbox({ items }).ok, false); });
t('聚合每日统计正确', () => { const d = aggregateDaily([{ kind: 'attempt', payload: { isCorrect: true }, occurredAt: '2026-12-27T10:00:00Z' }, { kind: 'hint', payload: {}, occurredAt: '2026-12-27T10:00:01Z' }, { kind: 'activity', payload: { seconds: 30 }, occurredAt: '2026-12-27T10:00:02Z' }]); assert.equal(d['2026-12-27'].attempts, 1); assert.equal(d['2026-12-27'].hints, 1); assert.equal(d['2026-12-27'].seconds, 30); });
t('薄弱分：未练过为 0，错得多更高', () => { const a = weaknessScore({ attempts: 0, correct: 0, activeWrong: 0 }); const b = weaknessScore({ attempts: 4, correct: 1, activeWrong: 2, daysSinceLast: 3 }); assert.equal(a, 0); assert.ok(b > 0.4 && b <= 1); });
t('路由映射：新入口与旧 id 都落到正确入口', () => { assert.deepEqual(resolveRoute('learn'), { hub: 'learn', view: 'study', legacy: null }); assert.equal(resolveRoute('kb').hub, 'learn'); assert.equal(resolveRoute('bank').hub, 'practice'); assert.equal(resolveRoute('collection').hub, 'analysis'); assert.equal(resolveRoute('settings').hub, 'me'); });
t('hubOfView / tabOfView', () => { assert.equal(hubOfView('formula'), 'learn'); assert.equal(tabOfView('kb'), 'kb'); assert.equal(tabOfView('study'), 'course'); });
console.log(`\nV5 契约单测：${passed} 通过`);
