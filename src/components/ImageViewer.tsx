// 统一高清图片查看器（V4.1）
// 解决：旧版 `.lightbox-body img { max-height: 68vh }` 把长图（第 5 讲导图 1280×7846、原卷 3969×5613）
// 压成细条/看不清的问题；同时提供适应宽度 / 适应整页 / 100% 原图 / 缩放 / 拖拽平移 / 双指捏合 / 键盘翻页。
//
// 依赖方向：ImageViewer → store / lib/utils（绝不反向 import ./ui，避免循环依赖）。
import { useEffect, useRef, useState } from 'preact/hooks';
import { store } from '../store';
import { mediaUrl } from '../lib/utils';
import { effectiveScale, anchoredScroll, pinchMetrics, clamp, clampScale, VIEWER_PAD, MIN_SCALE, MAX_SCALE } from '../core/vanilla/viewer-math.mjs';

export interface ImageViewerItem { src: string; title: string }
export interface ImageViewerProps {
  items: ImageViewerItem[];
  initialIndex?: number;
  defaultFit?: 'width' | 'page';
}
type Mode = 'fit-width' | 'fit-page' | 'custom';



export function ImageViewer(props: ImageViewerProps) {
  const items = props.items || [];
  const total = items.length;
  const initIdx = clamp(props.initialIndex ?? 0, 0, Math.max(0, total - 1));

  const [idx, setIdx] = useState(initIdx);
  const item = items[idx] || items[0];
  const [mode, setMode] = useState<Mode>(props.defaultFit === 'page' ? 'fit-page' : 'fit-width');
  const [customScale, setCustomScale] = useState(1);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [stageSize, setStageSize] = useState({ w: 0, h: 0 });
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // 最新状态引用：键盘/滚轮/指针监听只注册一次，读取 ref 里的最新值，避免闭包过期
  const latest = useRef({ idx, mode, customScale, natural, stageSize });
  latest.current = { idx, mode, customScale, natural, stageSize };

  // 外部 items / initialIndex 变化时校正
  useEffect(() => {
    const n = clamp(props.initialIndex ?? 0, 0, Math.max(0, (props.items || []).length - 1));
    setIdx(n);
    setNatural(null);
    setMode(props.defaultFit === 'page' ? 'fit-page' : 'fit-width');
    setCustomScale(1);
  }, [(props.items || []).length, props.initialIndex, props.defaultFit]);

  // 图片可能命中缓存：onLoad 前已完成时主动读取 naturalWidth（否则 natural 永远为 null → 领 100% 卡住）
  useEffect(() => {
    const el = imgRef.current;
    if (!el) return;
    const apply = () => {
      if (el.naturalWidth > 0 && el.naturalHeight > 0) {
        setNatural((prev) => (prev && prev.w === el.naturalWidth && prev.h === el.naturalHeight ? prev : { w: el.naturalWidth, h: el.naturalHeight }));
      }
    };
    if (el.complete && el.naturalWidth > 0) apply();
    el.addEventListener('load', apply);
    return () => el.removeEventListener('load', apply);
  }, [idx, item?.src]);

  // 观察舞台尺寸（ResizeObserver 回调里更新 stageSize）
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setStageSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(update);
      ro.observe(el);
    }
    window.addEventListener('resize', update);
    return () => { if (ro) ro.disconnect(); window.removeEventListener('resize', update); };
  }, []);

  // ---------------- 尺寸计算 ----------------
  const effScale = effectiveScale(mode, natural, stageSize, customScale);

  // 缩放（可带锚点：视口内坐标 cx, cy），保持锚点不动
  function zoomBy(factor: number, anchor?: { cx: number; cy: number }) {
    const L = latest.current;
    const before = effectiveScale(L.mode, L.natural, L.stageSize, L.customScale);
    const next = clampScale(before * factor);
    const cx = anchor ? anchor.cx : (stageRef.current ? stageRef.current.clientWidth / 2 : 0);
    const cy = anchor ? anchor.cy : (stageRef.current ? stageRef.current.clientHeight / 2 : 0);
    const apply = () => {
      const st = stageRef.current;
      if (!st) return;
      const pos = anchoredScroll({ scrollLeft: st.scrollLeft, scrollTop: st.scrollTop, cx, cy, beforeScale: before, nextScale: next });
      st.scrollLeft = pos.scrollLeft;
      st.scrollTop = pos.scrollTop;
    };
    setCustomScale(next);
    setMode('custom');
    requestAnimationFrame(apply);
  }

  function goTo(n: number) {
    const L = latest.current;
    if (n < 0 || n >= total) return;
    setIdx(n);
    setNatural(null);
    const st = stageRef.current;
    if (st) { st.scrollTop = 0; st.scrollLeft = 0; }
    // 预加载相邻页
    for (const k of [n - 1, n + 1]) {
      if (k >= 0 && k < total && items[k]?.src) {
        const im = new Image();
        im.src = mediaUrl(items[k].src);
      }
    }
  }

  // 工具回调的最新引用（给全局键盘/滚轮监听使用）
  const cb = useRef({ zoomBy, goTo, setMode, setCustomScale });
  cb.current = { zoomBy, goTo, setMode, setCustomScale };

  // ---------------- 键盘快捷键（注册一次） ----------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      const L = latest.current;
      if (e.key === 'Escape') return; // 交给 ModalHost 原有关闭逻辑
      if (e.key === 'ArrowLeft') {
        if (L.idx <= 0) return;
        e.preventDefault(); e.stopPropagation();
        cb.current.goTo(L.idx - 1);
      } else if (e.key === 'ArrowRight') {
        if (L.idx >= items.length - 1) return;
        e.preventDefault(); e.stopPropagation();
        cb.current.goTo(L.idx + 1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault(); e.stopPropagation();
        cb.current.zoomBy(1.25);
      } else if (e.key === '-') {
        e.preventDefault(); e.stopPropagation();
        cb.current.zoomBy(1 / 1.25);
      } else if (e.key === '0') {
        e.preventDefault(); e.stopPropagation();
        cb.current.setMode('fit-width');
      } else if (e.key === '1') {
        e.preventDefault(); e.stopPropagation();
        cb.current.setMode('custom'); cb.current.setCustomScale(1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [items.length]);

  // ---------------- Ctrl/Alt + 滚轮缩放（锚点为光标） ----------------
  useEffect(() => {
    const st = stageRef.current;
    if (!st) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.altKey)) return; // 普通滚轮：原生上下滚动看长图
      e.preventDefault();
      const rect = st.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      cb.current.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, { cx, cy });
    };
    st.addEventListener('wheel', onWheel, { passive: false });
    return () => st.removeEventListener('wheel', onWheel);
  }, []);

  // ---------------- 鼠标拖拽平移 + 触屏单指平移/双指捏合 ----------------
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const drag = useRef<{ id: number; x: number; y: number; sl: number; st: number } | null>(null);
  const pinch = useRef<{ dist: number; mx: number; my: number } | null>(null);
  const draggedRef = useRef(false);

  function onPointerDown(e: PointerEvent) {
    const st = stageRef.current;
    if (!st) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      const canPan = st.scrollWidth > st.clientWidth || st.scrollHeight > st.clientHeight;
      if (!canPan) return;
      draggedRef.current = false;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: st.scrollLeft, st: st.scrollTop };
      try { st.setPointerCapture(e.pointerId); } catch {}
      setDragging(true);
      e.preventDefault();
      return;
    }
    // 触屏：双指进入捏合
    if (pointers.current.size >= 2) {
      const pts = [...pointers.current.values()].slice(0, 2);
      pinch.current = pinchMetrics(pts[0], pts[1]);
      drag.current = null;
    } else if (pointers.current.size === 1) {
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sl: st.scrollLeft, st: st.scrollTop };
    }
  }

  function onPointerMove(e: PointerEvent) {
    const st = stageRef.current;
    if (!st) return;
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (e.pointerType === 'mouse') {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) draggedRef.current = true;
      st.scrollLeft = d.sl - dx;
      st.scrollTop = d.st - dy;
      return;
    }
    // 触屏
    if (pointers.current.size >= 2 && pinch.current) {
      const pts = [...pointers.current.values()].slice(0, 2);
      const { dist: d, mx, my } = pinchMetrics(pts[0], pts[1]);
      const prev = pinch.current;
      const rect = st.getBoundingClientRect();
      const ax = mx - rect.left, ay = my - rect.top;
      if (prev.dist > 0) {
        const factor = d / prev.dist;
        if (Math.abs(factor - 1) > 0.002) cb.current.zoomBy(factor, { cx: ax, cy: ay });
      }
      st.scrollLeft -= mx - prev.mx;
      st.scrollTop -= my - prev.my;
      pinch.current = { dist: d, mx, my };
      e.preventDefault();
    } else if (drag.current && drag.current.id === e.pointerId) {
      const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
      st.scrollLeft = drag.current.sl - dx;
      st.scrollTop = drag.current.st - dy;
      e.preventDefault();
    }
  }

  function endPointer(e: PointerEvent) {
    pointers.current.delete(e.pointerId);
    const st = stageRef.current;
    if (drag.current && drag.current.id === e.pointerId) {
      drag.current = null;
      if (e.pointerType === 'mouse') setDragging(false);
    }
    if (pointers.current.size < 2) pinch.current = null;
    if (st) { try { if (st.hasPointerCapture(e.pointerId)) st.releasePointerCapture(e.pointerId); } catch {} }
  }

  // 双击：fit-width ↔ 1.8×；点击（未拖动）时不做其他动作
  function onDoubleClick(e: MouseEvent) {
    const st = stageRef.current;
    if (!st) return;
    const rect = st.getBoundingClientRect();
    const anchor = { cx: e.clientX - rect.left, cy: e.clientY - rect.top };
    if (latest.current.mode === 'fit-width') {
      cb.current.zoomBy(1.8, anchor);
    } else {
      cb.current.setMode('fit-width');
    }
  }

  // 当前图适宽比例（给 caption / toolbar 显示）
  const fitWidthScale = effectiveScale('fit-width', natural, stageSize, customScale);


  return (
    <div class="iv-root">
      <div class="iv-toolbar">
        <button type="button" class={`btn sm ${mode === 'fit-width' ? 'primary' : ''}`} onClick={() => setMode('fit-width')}>适应宽度</button>
        <button type="button" class={`btn sm ${mode === 'fit-page' ? 'primary' : ''}`} onClick={() => setMode('fit-page')}>适应整页</button>
        <button type="button" class={`btn sm ${mode === 'custom' && customScale === 1 ? 'primary' : ''}`} onClick={() => { setMode('custom'); setCustomScale(1); }}>100%</button>
        <button type="button" class="btn sm" aria-label="缩小" onClick={() => zoomBy(1 / 1.25)}>−</button>
        <span class="iv-pct" data-testid="iv-pct">{Math.round(effScale * 100)}%</span>
        <button type="button" class="btn sm" aria-label="放大" onClick={() => zoomBy(1.25)}>+</button>
        {total > 1 && (
          <>
            <span class="iv-sep" />
            <button type="button" class="btn sm" disabled={idx <= 0} onClick={() => goTo(idx - 1)}>上一页</button>
            <span class="iv-page" data-testid="iv-page">{idx + 1} / {total}</span>
            <button type="button" class="btn sm" disabled={idx >= total - 1} onClick={() => goTo(idx + 1)}>下一页</button>
          </>
        )}
      </div>
      <div
        class="iv-stage"
        ref={stageRef}
        style={{ cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onDblClick={onDoubleClick}
      >
        {item ? (
          <img
            ref={imgRef}
            key={item.src + '#' + idx}
            src={mediaUrl(item.src)}
            alt={item.title}
            draggable={false}
            onLoad={(e) => {
              const el = e.currentTarget as HTMLImageElement;
              setNatural({ w: el.naturalWidth || 1, h: el.naturalHeight || 1 });
            }}
            style={{
              width: natural ? Math.round(natural.w * effScale) + 'px' : undefined,
              height: natural ? Math.round(natural.h * effScale) + 'px' : 'auto',
              maxWidth: 'none',
              maxHeight: 'none',
              display: 'block',
              margin: '0 auto',
              userSelect: 'none',
            }}
          />
        ) : null}
      </div>
      <div class="iv-caption" data-testid="iv-caption">
        {item ? `${item.title} · ${idx + 1} / ${total}` : ''}
      </div>
    </div>
  );
}
