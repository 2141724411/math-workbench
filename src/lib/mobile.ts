/**
 * V5.2 手机端网页专属：运行环境判断与本地偏好。
 * - 手机壳：<html class="mw-mobile">（index 手机访问自动加，或 mobile.html 强制加）
 * - mobile.html 入口：额外带 mw-mobile-only（桌面打开走机框预览）
 */
export const MOBILE_INSTALL_DISMISS_KEY = 'mw_mobile_install_dismissed';
export const MOBILE_FOCUS_KEY = 'mw_mobile_focus';

export function isMobileShell(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('mw-mobile');
}

export function isMobileOnlyEntry(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('mw-mobile-only');
}

export function isStandaloneMode(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  } catch { return false; }
}

/** 题库是否默认「一题一屏」（仅手机壳读取，桌面端不走） */
export function readMobileFocusPref(): boolean {
  try {
    const v = localStorage.getItem(MOBILE_FOCUS_KEY);
    return v === null ? true : v === '1';
  } catch { return true; }
}

export function writeMobileFocusPref(on: boolean): void {
  try { localStorage.setItem(MOBILE_FOCUS_KEY, on ? '1' : '0'); } catch { /* ignore */ }
}
