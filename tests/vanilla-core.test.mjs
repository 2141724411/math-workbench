// Phase 1 原生 JavaScript 基础层单测（不经编译、无框架依赖，直接 node 运行）
import assert from 'node:assert/strict';
import { effectiveScale, anchoredScroll, pinchMetrics, clampScale, VIEWER_PAD, MIN_SCALE, MAX_SCALE } from '../src/core/vanilla/viewer-math.mjs';
import { parseViewHash, buildViewHash } from '../src/core/vanilla/hash-route.mjs';
import { readJson, writeJson, removeKey } from '../src/core/vanilla/safe-storage.mjs';
import { buildEnvelope, unwrapEnvelope, ENVELOPE_FORMAT } from '../src/core/vanilla/backup-envelope.mjs';

let n = 0;
function ok(name, fn) { fn(); n++; console.log('  PASS', name); }

ok('clampScale 限幅并处理 NaN', () => {
  assert.equal(clampScale(0.0001), MIN_SCALE);
  assert.equal(clampScale(999), MAX_SCALE);
  assert.equal(clampScale(NaN), 1);
});
ok('fit-width 与 ImageViewer 原公式一致', () => {
  const s = effectiveScale('fit-width', { w: 1280, h: 7846 }, { w: 1278, h: 600 }, 1);
  assert.equal(s, (1278 - VIEWER_PAD) / 1280);
  assert.equal(Math.round(1280 * s), 1254);
});
ok('fit-page 取宽高较小比例', () => {
  const s = effectiveScale('fit-page', { w: 1000, h: 2000 }, { w: 524, h: 424 }, 1);
  assert.equal(s, (424 - VIEWER_PAD) / 2000);
});
ok('fit-width 极小舞台不低于 0.02，缺尺寸返回 1', () => {
  assert.equal(effectiveScale('fit-width', { w: 100000, h: 10 }, { w: 10, h: 10 }, 1), 0.02);
  assert.equal(effectiveScale('fit-width', null, { w: 800, h: 600 }, 1), 1);
});
ok('anchoredScroll 保持锚点屏幕位置不动', () => {
  const before = 1, next = 2, cx = 300, cy = 150, sl = 100, st = 400;
  const out = anchoredScroll({ scrollLeft: sl, scrollTop: st, cx, cy, beforeScale: before, nextScale: next });
  // 缩放前锚点对应内容坐标 (sl+cx)*before = 400；(out.sl + cx)*next 应 = (sl+cx)*before + (1-ratio)*cx*? —— 直接用像素点校验：
  // 内容点 X 满足 (X - sl)*before? 标准 scroll 变换 X_screen = (X_content)*next - scrollLeft
  // 取内容坐标点 P = (sl+cx)/before，缩放后屏幕位置 = P*next - out.sl 应等于 cx
  const P = (sl + cx) / before;
  assert.ok(Math.abs(P * next - out.scrollLeft - cx) < 1e-9);
  const Py = (st + cy) / before;
  assert.ok(Math.abs(Py * next - out.scrollTop - cy) < 1e-9);
});
ok('pinchMetrics 距离与中点正确且重合时兜底 1', () => {
  assert.deepEqual(pinchMetrics({ x: 0, y: 0 }, { x: 3, y: 4 }), { dist: 5, mx: 1.5, my: 2 });
  assert.equal(pinchMetrics({ x: 5, y: 5 }, { x: 5, y: 5 }).dist, 1);
});
ok('hash-route 解析与构造', () => {
  const ids = ['kb', 'bank', 'study'];
  assert.equal(parseViewHash('#/kb', ids), 'kb');
  assert.equal(parseViewHash('#kb?x=1', ids), 'kb');
  assert.equal(parseViewHash('#/unknown', ids), null);
  assert.equal(parseViewHash('', ids), null);
  assert.equal(parseViewHash('#/', ids), null);
  assert.equal(buildViewHash('study'), '#/study');
});
ok('safe-storage 读写与损坏回退、异常不抛出', () => {
  const mem = new Map();
  const st = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  assert.equal(writeJson(st, 'a', { x: 1 }), true);
  assert.deepEqual(readJson(st, 'a', null), { x: 1 });
  mem.set('bad', '{broken');
  assert.deepEqual(readJson(st, 'bad', { d: 1 }), { d: 1 });
  assert.equal(readJson(st, 'missing', 'fb'), 'fb');
  assert.equal(removeKey(st, 'a'), true);
  assert.equal(readJson(st, 'a', null), null);
  const evil = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('QuotaExceeded'); }, removeItem() { throw new Error('x'); } };
  assert.deepEqual(readJson(evil, 'k', 42), 42);
  assert.equal(writeJson(evil, 'k', 1), false);
  assert.equal(removeKey(evil, 'k'), false);
});
ok('backup-envelope 打包解包与裸对象兼容', () => {
  const data = { v4: { wrong: [1, 2, 3] }, meta: { v: 4 } };
  const env = buildEnvelope(data, '4.2.0');
  assert.equal(env.format, ENVELOPE_FORMAT);
  assert.equal(env.appVersion, '4.2.0');
  assert.deepEqual(unwrapEnvelope(env), data);
  assert.deepEqual(unwrapEnvelope(data), data);
});
ok('backup-envelope 拒绝非法与超大载荷', () => {
  assert.throws(() => buildEnvelope(null));
  assert.throws(() => buildEnvelope([1, 2]));
  assert.throws(() => unwrapEnvelope('str'));
  assert.throws(() => unwrapEnvelope({ format: ENVELOPE_FORMAT, data: null }));
  assert.throws(() => unwrapEnvelope({ big: 'x'.repeat(5000) }, 1024));
});

console.log(`vanilla-core 单测全部通过：${n}/${n}`);
