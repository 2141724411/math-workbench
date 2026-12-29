/**
 * V5 动态函数绘图（Canvas 2D）：
 * - 默认内置几类教学函数，可切换函数并拖动 a/b/c 滑块实时重算
 * - 叠加显示：导数切线、定积分面积、极值点
 * - 只重绘 Canvas，不动页面其它 DOM；拖动滑块用 rAF 合并
 * 数值校验：切线斜率用数值微分、积分用辛普森、极值点用导数零点估计。
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

interface PlotSpec { id: string; name: string; expr: string; params: { name: string; min: number; max: number; step: number; value: number }[]; }

const PRESETS: PlotSpec[] = [
  { id: 'quad', name: '二次函数 a·x² + b·x + c', expr: 'a*x^2 + b*x + c', params: [{ name: 'a', min: -2, max: 2, step: 0.1, value: 1 }, { name: 'b', min: -4, max: 4, step: 0.1, value: -2 }, { name: 'c', min: -3, max: 3, step: 0.1, value: -1 }] },
  { id: 'sin', name: '正弦 a·sin(b·x + c)', expr: 'a*sin(b*x + c)', params: [{ name: 'a', min: 0.2, max: 2, step: 0.1, value: 1 }, { name: 'b', min: 0.5, max: 3, step: 0.1, value: 1 }, { name: 'c', min: -3.14, max: 3.14, step: 0.1, value: 0 }] },
  { id: 'exp', name: '指数 a·e^(b·x)', expr: 'a*exp(b*x)', params: [{ name: 'a', min: 0.2, max: 2, step: 0.1, value: 1 }, { name: 'b', min: -1.5, max: 1.5, step: 0.1, value: 0.5 }] },
  { id: 'ln', name: '对数 a·ln(b·x + c)', expr: 'a*ln(b*x + c)', params: [{ name: 'a', min: 0.2, max: 2, step: 0.1, value: 1 }, { name: 'b', min: 0.5, max: 2, step: 0.1, value: 1 }, { name: 'c', min: 1, max: 4, step: 0.1, value: 1 }] }
];

// 轻量表达式解析器（纯手写，不走动态代码执行）：支持 + - * / ^、括号、sin/cos/tan/exp/ln/sqrt/abs、x 与参数 a/b/c
type Tok = { k: 'num' | 'id' | 'op' | 'lp' | 'rp'; v: string };
function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) { let j = i; while (j < src.length && /[0-9.]/.test(src[j])) j++; out.push({ k: 'num', v: src.slice(i, j) }); i = j; continue; }
    if (/[a-zA-Z]/.test(c)) { let j = i; while (j < src.length && /[a-zA-Z0-9]/.test(src[j])) j++; out.push({ k: 'id', v: src.slice(i, j) }); i = j; continue; }
    if ('+-*/^'.includes(c)) { out.push({ k: 'op', v: c }); i++; continue; }
    if (c === '(') { out.push({ k: 'lp', v: c }); i++; continue; }
    if (c === ')') { out.push({ k: 'rp', v: c }); i++; continue; }
    throw new Error('非法字符: ' + c);
  }
  return out;
}
const FUNCS: Record<string, (x: number) => number> = { sin: Math.sin, cos: Math.cos, tan: Math.tan, exp: Math.exp, ln: Math.log, sqrt: Math.sqrt, abs: Math.abs };
function parseProgram(tokens: Tok[]): (x: number, p: Record<string, number>) => number {
  let pos = 0;
  const peek = () => tokens[pos];
  const primary = (): ((x: number, p: Record<string, number>) => number) => {
    const t = tokens[pos++];
    if (!t) return () => NaN;
    if (t.k === 'num') { const n = parseFloat(t.v); return () => n; }
    if (t.k === 'id') {
      if (t.v === 'x') return (x) => x;
      if (t.v === 'a' || t.v === 'b' || t.v === 'c') return (_x, p) => p[t.v] ?? 0;
      if (FUNCS[t.v]) {
        const inner = expression(); // 跳过 '('
        if (tokens[pos] && tokens[pos].k === 'rp') pos++;
        const f = FUNCS[t.v];
        return (x, p) => f(inner(x, p));
      }
      return () => NaN;
    }
    if (t.k === 'lp') {
      const e = expression();
      if (tokens[pos] && tokens[pos].k === 'rp') pos++;
      return e;
    }
    if (t.k === 'op' && (t.v === '-' || t.v === '+')) {
      const e = primary();
      return t.v === '-' ? (x, p) => -e(x, p) : e;
    }
    return () => NaN;
  };
  const power = (): ((x: number, p: Record<string, number>) => number) => {
    let base = primary();
    if (peek() && peek().k === 'op' && peek().v === '^') { pos++; const exp = power(); const b0 = base; return (x, p) => Math.pow(b0(x, p), exp(x, p)); }
    return base;
  };
  const term = (): ((x: number, p: Record<string, number>) => number) => {
    let left = power();
    while (peek() && peek().k === 'op' && (peek().v === '*' || peek().v === '/')) {
      const op = tokens[pos++].v; const right = power(); const l0 = left;
      left = op === '*' ? (x, p) => l0(x, p) * right(x, p) : (x, p) => l0(x, p) / right(x, p);
    }
    return left;
  };
  function expression(): ((x: number, p: Record<string, number>) => number) {
    let left = term();
    while (peek() && peek().k === 'op' && (peek().v === '+' || peek().v === '-')) {
      const op = tokens[pos++].v; const right = term(); const l0 = left;
      left = op === '+' ? (x, p) => l0(x, p) + right(x, p) : (x, p) => l0(x, p) - right(x, p);
    }
    return left;
  }
  return expression();
}
const EXPR_CACHE = new Map<string, (x: number, p: Record<string, number>) => number>();
function evalExpr(expr: string, x: number, p: Record<string, number>): number {
  try {
    let fn = EXPR_CACHE.get(expr);
    if (!fn) { fn = parseProgram(tokenize(expr)); EXPR_CACHE.set(expr, fn); }
    const v = fn(x, p);
    return Number.isFinite(v) ? v : NaN;
  } catch { return NaN; }
}

/** 数值导数（中心差分） */
function numDerivative(expr: string, x: number, p: Record<string, number>): number {
  const h = 1e-5;
  return (evalExpr(expr, x + h, p) - evalExpr(expr, x - h, p)) / (2 * h);
}

/** 复合辛普森积分 */
function integrate(expr: string, a: number, b: number, p: Record<string, number>, n = 400): number {
  if (n % 2) n++;
  const h = (b - a) / n;
  let sum = evalExpr(expr, a, p) + evalExpr(expr, b, p);
  for (let i = 1; i < n; i++) {
    const v = evalExpr(expr, a + i * h, p);
    if (!Number.isFinite(v)) return NaN;
    sum += v * (i % 2 ? 4 : 2);
  }
  return (sum * h) / 3;
}

/** 找区间内的极值点（导数变号处，二分细化） */
function findExtrema(expr: string, xMin: number, xMax: number, p: Record<string, number>): { x: number; y: number; kind: 'max' | 'min' }[] {
  const out: { x: number; y: number; kind: 'max' | 'min' }[] = [];
  const N = 800;
  let prevX = xMin, prevD = numDerivative(expr, prevX, p);
  for (let i = 1; i <= N; i++) {
    const x = xMin + ((xMax - xMin) * i) / N;
    const d = numDerivative(expr, x, p);
    if (Number.isFinite(prevD) && Number.isFinite(d) && prevD * d < 0) {
      let lo = prevX, hi = x, dLo = prevD;
      for (let k = 0; k < 30; k++) {
        const mid = (lo + hi) / 2;
        const dm = numDerivative(expr, mid, p);
        if (dLo * dm <= 0) hi = mid; else { lo = mid; dLo = dm; }
      }
      const rx = (lo + hi) / 2;
      const y = evalExpr(expr, rx, p);
      if (Number.isFinite(y)) out.push({ x: rx, y, kind: prevD > 0 ? 'max' : 'min' });
    }
    prevX = x; prevD = d;
  }
  return out;
}

export function FunctionPlot({ compact = false }: { compact?: boolean }) {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const preset = PRESETS.find(p => p.id === presetId) || PRESETS[0];
  const [vals, setVals] = useState<Record<string, number>>(() => Object.fromEntries(preset.params.map(p => [p.name, p.value])));
  const [showTangent, setShowTangent] = useState(true);
  const [showArea, setShowArea] = useState(true);
  const [showExtrema, setShowExtrema] = useState(true);
  const [x0, setX0] = useState(1.2);
  const [areaA, setAreaA] = useState(-1.5);
  const [areaB, setAreaB] = useState(1.8);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<any>(null);

  const switchPreset = (id: string) => {
    const p = PRESETS.find(x => x.id === id)!;
    setPresetId(id);
    setVals(Object.fromEntries(p.params.map(pm => [pm.name, pm.value])));
  };

  // 数值结果（用于显示与自检）
  const stats = useMemo(() => {
    const y0 = evalExpr(preset.expr, x0, vals);
    const slope = numDerivative(preset.expr, x0, vals);
    const area = integrate(preset.expr, areaA, areaB, vals);
    const extrema = findExtrema(preset.expr, -4, 4, vals);
    return { y0, slope, area, extrema };
  }, [presetId, JSON.stringify(vals), x0, areaA, areaB]);

  const draw = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const pad = 34;
    const xMin = -4, xMax = 4;
    const yMin = -4, yMax = 4;
    const sx = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * (W - 2 * pad);
    const sy = (y: number) => H - pad - ((y - yMin) / (yMax - yMin)) * (H - 2 * pad);

    // 网格 + 坐标轴
    ctx.strokeStyle = 'rgba(148,163,184,.28)';
    ctx.lineWidth = 1;
    for (let gx = Math.ceil(xMin); gx <= xMax; gx++) { ctx.beginPath(); ctx.moveTo(sx(gx), sy(yMin)); ctx.lineTo(sx(gx), sy(yMax)); ctx.stroke(); }
    for (let gy = Math.ceil(yMin); gy <= yMax; gy++) { ctx.beginPath(); ctx.moveTo(sx(xMin), sy(gy)); ctx.lineTo(sx(xMax), sy(gy)); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(71,85,105,.9)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(sx(xMin), sy(0)); ctx.lineTo(sx(xMax), sy(0)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx(0), sy(yMin)); ctx.lineTo(sx(0), sy(yMax)); ctx.stroke();
    ctx.fillStyle = 'rgba(100,116,139,.9)'; ctx.font = '11px sans-serif';
    ctx.fillText('x', sx(xMax) - 10, sy(0) + 14); ctx.fillText('y', sx(0) + 8, sy(yMin) + 12);

    // 定积分面积
    if (showArea) {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 200; i++) {
        const x = areaA + ((areaB - areaA) * i) / 200;
        const y = evalExpr(preset.expr, x, vals);
        if (!Number.isFinite(y)) continue;
        if (!started) { ctx.moveTo(sx(x), sy(0)); ctx.lineTo(sx(x), sy(y)); started = true; } else ctx.lineTo(sx(x), sy(y));
      }
      if (started) { ctx.lineTo(sx(areaB), sy(0)); ctx.closePath(); ctx.fillStyle = 'rgba(26,86,219,.16)'; ctx.fill(); }
    }

    // 函数曲线
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i <= 400; i++) {
      const x = xMin + ((xMax - xMin) * i) / 400;
      const y = evalExpr(preset.expr, x, vals);
      if (!Number.isFinite(y) || Math.abs(y) > 50) { pen = false; continue; }
      if (!pen) { ctx.moveTo(sx(x), sy(y)); pen = true; } else ctx.lineTo(sx(x), sy(y));
    }
    ctx.strokeStyle = '#1A56DB'; ctx.lineWidth = 2.4; ctx.stroke();

    // 极值点
    if (showExtrema) {
      for (const e of stats.extrema) {
        if (e.x < xMin || e.x > xMax) continue;
        ctx.beginPath(); ctx.arc(sx(e.x), sy(e.y), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = e.kind === 'max' ? '#E84C88' : '#0d9488'; ctx.fill();
        ctx.fillStyle = 'rgba(15,23,42,.75)'; ctx.font = '11px sans-serif';
        ctx.fillText(`${e.kind === 'max' ? '极大' : '极小'} (${e.x.toFixed(2)}, ${e.y.toFixed(2)})`, sx(e.x) + 6, sy(e.y) - 6);
      }
    }

    // 切线
    if (showTangent && Number.isFinite(stats.y0) && Number.isFinite(stats.slope)) {
      const k = stats.slope, b = stats.y0 - k * x0;
      ctx.beginPath(); ctx.moveTo(sx(xMin), sy(k * xMin + b)); ctx.lineTo(sx(xMax), sy(k * xMax + b));
      ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(sx(x0), sy(stats.y0), 4, 0, Math.PI * 2); ctx.fillStyle = '#f59e0b'; ctx.fill();
    }
  };

  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(draw);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [presetId, vals, showTangent, showArea, showExtrema, x0, areaA, areaB]);

  return (
    <div class="fnplot" data-plot="1">
      <div class="fnplot-top">
        <select class="select" value={presetId} onChange={e => switchPreset((e.target as HTMLSelectElement).value)} aria-label="选择函数">
          {PRESETS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <div class="fnplot-toggles">
          <label><input type="checkbox" checked={showTangent} onChange={e => setShowTangent((e.target as HTMLInputElement).checked)} /> 切线</label>
          <label><input type="checkbox" checked={showArea} onChange={e => setShowArea((e.target as HTMLInputElement).checked)} /> 定积分面积</label>
          <label><input type="checkbox" checked={showExtrema} onChange={e => setShowExtrema((e.target as HTMLInputElement).checked)} /> 极值点</label>
        </div>
      </div>
      <canvas ref={canvasRef} class="fnplot-canvas" style={{ height: compact ? '240px' : '320px' }} aria-label="函数图像" />
      <div class="fnplot-readout" data-testid="plot-readout">
        切线斜率 f′({x0.toFixed(1)}) ≈ {Number.isFinite(stats.slope) ? stats.slope.toFixed(3) : '—'} ·
        定积分 ∫[{areaA}, {areaB}] f ≈ {Number.isFinite(stats.area) ? stats.area.toFixed(3) : '—'} ·
        极值点 {stats.extrema.length} 个
      </div>
      <div class="fnplot-params">
        {preset.params.map(pm => (
          <label key={pm.name} class="fnplot-param">
            <span>{pm.name} = {(vals[pm.name] ?? pm.value).toFixed(1)}</span>
            <input type="range" min={pm.min} max={pm.max} step={pm.step} value={vals[pm.name] ?? pm.value}
              onInput={e => setVals({ ...vals, [pm.name]: Number((e.target as HTMLInputElement).value) })} />
          </label>
        ))}
      </div>
      <div class="fnplot-sliders">
        <label class="fnplot-param"><span>切点 x₀ = {x0.toFixed(1)}</span><input type="range" min={-3} max={3} step={0.1} value={x0} onInput={e => setX0(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="fnplot-param"><span>积分下限 a = {areaA.toFixed(1)}</span><input type="range" min={-3} max={2} step={0.1} value={areaA} onInput={e => setAreaA(Number((e.target as HTMLInputElement).value))} /></label>
        <label class="fnplot-param"><span>积分上限 b = {areaB.toFixed(1)}</span><input type="range" min={-2} max={3} step={0.1} value={areaB} onInput={e => setAreaB(Number((e.target as HTMLInputElement).value))} /></label>
      </div>
    </div>
  );
}

/** 供测试使用：数值工具 */
export const __plotMath = { evalExpr, numDerivative, integrate, findExtrema };
