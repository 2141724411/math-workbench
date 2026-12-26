// 原生 JavaScript（三件套）· 图片查看器纯数学计算层
// 不依赖 Preact / React / DOM：浏览器原生 ES Module、Node 直接 import 均可运行。
export const VIEWER_PAD = 24;
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 8;

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export function clampScale(s) {
  return clamp(Number.isFinite(s) ? s : 1, MIN_SCALE, MAX_SCALE);
}

/**
 * 计算当前有效缩放比例。
 * @param {'fit-width'|'fit-page'|'custom'} mode
 * @param {{w:number,h:number}|null} natural 原图尺寸
 * @param {{w:number,h:number}} stageSize 舞台可视尺寸
 * @param {number} customScale 自定义缩放
 */
export function effectiveScale(mode, natural, stageSize, customScale) {
  if (mode === 'fit-width') {
    return natural && stageSize.w ? Math.max(0.02, (stageSize.w - VIEWER_PAD) / natural.w) : 1;
  }
  if (mode === 'fit-page') {
    return natural && stageSize.w && stageSize.h
      ? Math.max(0.02, Math.min((stageSize.w - VIEWER_PAD) / natural.w, (stageSize.h - VIEWER_PAD) / natural.h))
      : 1;
  }
  return customScale;
}

/**
 * 以视口内锚点 (cx, cy) 缩放后，计算保持锚点像素不动的新滚动位置。
 */
export function anchoredScroll({ scrollLeft, scrollTop, cx, cy, beforeScale, nextScale }) {
  const ratio = beforeScale > 0 ? nextScale / beforeScale : 1;
  return {
    scrollLeft: (scrollLeft + cx) * ratio - cx,
    scrollTop: (scrollTop + cy) * ratio - cy,
  };
}

/** 双指捏合的距离与中点（dist 最小为 1，避免除零）。 */
export function pinchMetrics(p1, p2) {
  const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
  return { dist: d || 1, mx: (p1.x + p2.x) / 2, my: (p1.y + p2.y) / 2 };
}
