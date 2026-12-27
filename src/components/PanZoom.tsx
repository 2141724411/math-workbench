/**
 * V5 通用平移缩放容器：给流程图 / SVG 示意图用。
 * - 双指捏合缩放 0.5x–4x，单指/鼠标拖拽平移，双击复位
 * - 缩放比例提示（放大/缩小后短暂显示）
 * - 边界回弹：拖出容器后松手回到边界内
 * - 不劫持页面纵向滚动：容器 touch-action: pan-y，只有横向拖动或双指才接管
 * - 只用 transform，不重排布局；拖动用 rAF 合并
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

interface Props {
  children: ComponentChildren;
  minScale?: number;
  maxScale?: number;
  initialScale?: number;
  /** 容器高度（px），默认 420 */
  height?: number;
  label?: string;
  class?: string;
}

interface Xform { scale: number; x: number; y: number }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function PanZoom({ children, minScale = 0.5, maxScale = 4, initialScale = 1, height = 440, label = '示意图', class: cls = '' }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [xf, setXf] = useState<Xform>({ scale: initialScale, x: 0, y: 0 });
  const [hint, setHint] = useState(false);
  const hintTimer = useRef<any>(null);
  const drag = useRef<{ id: number; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const pinch = useRef<{ dist: number; cx: number; cy: number; scale: number; x: number; y: number } | null>(null);
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const rafPending = useRef<any>(null);
  const lastTap = useRef(0);

  // 复位
  const reset = () => { setXf({ scale: initialScale, x: 0, y: 0 }); flashHint(); };
  function flashHint() { setHint(true); clearTimeout(hintTimer.current); hintTimer.current = setTimeout(() => setHint(false), 1200); }

  // 边界约束：平移范围不超过内容尺寸与容器差距
  function clampXf(next: Xform): Xform {
    const el = wrapRef.current;
    if (!el) return next;
    const w = el.clientWidth, h = el.clientHeight;
    const maxX = Math.max(0, (w * next.scale - w) / 2) + 40;
    const maxY = Math.max(0, (h * next.scale - h) / 2) + 40;
    return { scale: next.scale, x: clamp(next.x, -maxX, maxX), y: clamp(next.y, -maxY, maxY) };
  }

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) return; // 普通纵向滚动交还页面
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      setXf(prev => { const s = clamp(prev.scale * factor, minScale, maxScale); return clampXf({ ...prev, scale: s }); });
      flashHint();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  function onPointerDown(e: PointerEvent) {
    const el = wrapRef.current!;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, scale: xf.scale, x: xf.x, y: xf.y };
      drag.current = null;
      return;
    }
    if (pointers.current.size === 1) {
      // 双击复位（两个 pointerdown 间隔 < 320ms 且位移小）
      const now = Date.now();
      if (now - lastTap.current < 320) { reset(); lastTap.current = 0; return; }
      lastTap.current = now;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: xf.x, sy: xf.y, moved: false };
      // 注意：不能在 pointerdown 时立刻 setPointerCapture——否则 click 会被重定向到容器，
      // 导致容器内按钮/节点收不到点击。只在真正开始拖动后才捕获。
    }
  }
  function onPointerMove(e: PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const ratio = dist / Math.max(1, pinch.current.dist);
      const nextScale = clamp(pinch.current.scale * ratio, minScale, maxScale);
      schedule({ scale: nextScale, x: pinch.current.x + ((a.x + b.x) / 2 - pinch.current.cx), y: pinch.current.y + ((a.y + b.y) / 2 - pinch.current.cy) });
      return;
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      d.moved = true;
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {}
    }
    if (!d.moved) return;
    // 单指时只允许横向拖拽接管，纵向交给页面滚动（touch-action: pan-y）
    schedule({ scale: xf.scale, x: d.sx + dx, y: d.sy + dy });
  }
  function onPointerUp(e: PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (drag.current && drag.current.id === e.pointerId) {
      // 回弹：松手时把越界的位置夹回边界
      setXf(prev => clampXf(prev));
      drag.current = null;
    }
    flashHint();
  }
  function schedule(next: Xform) {
    if (rafPending.current) return;
    rafPending.current = requestAnimationFrame(() => {
      rafPending.current = null;
      setXf(prev => clampXf({ ...next, scale: clamp(next.scale, minScale, maxScale) }));
    });
  }

  const zoomBy = (factor: number) => setXf(prev => { const s = clamp(prev.scale * factor, minScale, maxScale); return { ...prev, scale: s }; });

  return (
    <div class={`pz-root ${cls}`} data-panzone="1">
      <div class="pz-toolbar" role="group" aria-label={`${label}缩放控制`}>
        <button type="button" class="pz-btn" aria-label="缩小" onClick={() => { zoomBy(1 / 1.25); flashHint(); }}>−</button>
        <button type="button" class="pz-btn" aria-label="放大" onClick={() => { zoomBy(1.25); flashHint(); }}>+</button>
        <button type="button" class="pz-btn" aria-label="复位" onClick={reset}>复位</button>
        <span class="pz-pct" data-testid="pz-pct" aria-live="polite">{Math.round(xf.scale * 100)}%</span>
      </div>
      <div
        ref={wrapRef}
        class="pz-viewport"
        style={{ height: `${height}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div class="pz-content" style={{ transform: `translate3d(${xf.x}px, ${xf.y}px, 0) scale(${xf.scale})` }}>
          {children}
        </div>
        <div class={`pz-hint ${hint ? 'show' : ''}`} aria-hidden={!hint}>双指缩放 · 拖动平移 · 双击复位</div>
      </div>
    </div>
  );
}
