export const VIEWER_PAD: number;
export const MIN_SCALE: number;
export const MAX_SCALE: number;
export type ViewerMode = 'fit-width' | 'fit-page' | 'custom';
export function clamp(v: number, lo: number, hi: number): number;
export function clampScale(s: number): number;
export function effectiveScale(mode: ViewerMode, natural: { w: number; h: number } | null, stageSize: { w: number; h: number }, customScale: number): number;
export function anchoredScroll(opts: { scrollLeft: number; scrollTop: number; cx: number; cy: number; beforeScale: number; nextScale: number }): { scrollLeft: number; scrollTop: number };
export function pinchMetrics(p1: { x: number; y: number }, p2: { x: number; y: number }): { dist: number; mx: number; my: number };
