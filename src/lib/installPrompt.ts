/**
 * PWA 安装提示全局单例（v4.5）
 * - 在 main.tsx 模块顶层、render() 之前初始化，防止 beforeinstallprompt 早于组件挂载而丢失
 * - 事件单例缓存、每次消费后立即清除，绝不重复调用同一个 prompt()
 * - 提供 loading / 4s 超时 / 异常 / 拒绝 四路明确反馈与全局安装指南弹窗状态
 */
import { useEffect, useState } from 'preact/hooks';

export interface BeforeInstallPromptEventLike extends Event {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallSnapshot {
  hasPrompt: boolean;
  installed: boolean;
  busy: boolean;
  notice: string;
  guideOpen: boolean;
}

const INSTALL_TIMEOUT_MS = 4000;

let deferredPrompt: BeforeInstallPromptEventLike | null = null;
let inited = false;
let busy = false;
let installedFlag = false;
let notice = '';
let guideOpen = false;

const listeners = new Set<() => void>();

function computeStandalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  } catch {
    return false;
  }
}

export function getInstallSnapshot(): InstallSnapshot {
  return {
    hasPrompt: !!deferredPrompt,
    installed: installedFlag || computeStandalone(),
    busy,
    notice,
    guideOpen,
  };
}

function notify() {
  for (const fn of listeners) fn();
}

export function subscribeInstall(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function useInstallState(): InstallSnapshot {
  const [snap, setSnap] = useState<InstallSnapshot>(() => getInstallSnapshot());
  useEffect(() => {
    const sync = () => setSnap(getInstallSnapshot());
    sync();
    return subscribeInstall(sync);
  }, []);
  return snap;
}

export function initInstallPromptCapture(): void {
  if (inited || typeof window === 'undefined') return;
  inited = true;
  installedFlag = computeStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    if (installedFlag || computeStandalone()) return;
    deferredPrompt = e as BeforeInstallPromptEventLike;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    installedFlag = true;
    deferredPrompt = null;
    busy = false;
    notice = '已安装到桌面，可从桌面图标直接打开';
    guideOpen = false;
    notify();
  });

  try {
    const mq = window.matchMedia('(display-mode: standalone)');
    const onMode = () => { if (computeStandalone()) { installedFlag = true; deferredPrompt = null; notify(); } };
    if (mq.addEventListener) mq.addEventListener('change', onMode);
  } catch { /* ignore */ }
}

export function openInstallGuide(msg?: string): void {
  guideOpen = true;
  if (typeof msg === 'string') notice = msg;
  notify();
}

export function closeInstallGuide(): void {
  guideOpen = false;
  notify();
}

export function clearInstallNotice(): void {
  if (!notice) return;
  notice = '';
  notify();
}

let activeTimeout: ReturnType<typeof setTimeout> | null = null;

export async function requestInstall(): Promise<void> {
  if (busy) return;
  if (installedFlag || computeStandalone()) {
    installedFlag = true;
    notice = '已经安装到桌面，可从桌面图标直接打开';
    notify();
    return;
  }
  const evt = deferredPrompt;
  if (!evt) {
    notice = '当前浏览器未提供一键安装入口，请按下方图文步骤操作，或复制链接到系统浏览器安装';
    guideOpen = true;
    notify();
    return;
  }

  // 立即从单例取出并清空，确保同一事件绝不二次消费
  deferredPrompt = null;
  busy = true;
  notice = '';
  notify();

  if (activeTimeout) clearTimeout(activeTimeout);

  const timeoutP = new Promise<'timeout'>((resolve) => {
    activeTimeout = setTimeout(() => resolve('timeout'), INSTALL_TIMEOUT_MS);
  });

  const runP = (async (): Promise<'accepted' | 'dismissed' | 'error'> => {
    try {
      await evt.prompt();
      const choice = await evt.userChoice;
      return choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      return 'error';
    }
  })();

  const result = await Promise.race([runP, timeoutP]);
  if (activeTimeout) { clearTimeout(activeTimeout); activeTimeout = null; }

  busy = false;
  if (result === 'accepted') {
    notice = '已请求安装，请留意手机桌面图标';
  } else if (result === 'dismissed') {
    notice = '已取消安装，需要时随时可以再装';
  } else if (result === 'timeout') {
    notice = '系统安装框未弹出，可能被当前浏览器限制，请直接用下方方法安装';
    guideOpen = true;
  } else {
    notice = '浏览器拦截了快捷安装，请按下方步骤从浏览器菜单添加';
    guideOpen = true;
  }
  notify();
}

export type BrowserGuideKind =
  | 'wechat'
  | 'chrome-android'
  | 'huawei'
  | 'xiaomi'
  | 'oppo-vivo'
  | 'android-other'
  | 'ios-safari'
  | 'ios-other'
  | 'desktop';

export function detectBrowserKind(ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): BrowserGuideKind {
  const s = ua || '';
  if (/MicroMessenger/i.test(s) || /\bQQ\/|QQBrowser/i.test(s)) {
    if (/QQBrowser/i.test(s)) return /Android/i.test(s) ? 'android-other' : 'desktop';
    return 'wechat';
  }
  const isIOS = /iPhone|iPad|iPod/i.test(s) || (/Macintosh/i.test(s) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
  if (isIOS) {
    return /Safari/i.test(s) && !/CriOS|EdgiOS|FxiOS/i.test(s) ? 'ios-safari' : 'ios-other';
  }
  const isAndroid = /Android/i.test(s);
  if (isAndroid) {
    if (/HuaweiBrowser|HBPC/i.test(s) || (/HUAWEI|HONOR/i.test(s) && !/Chrome\//i.test(s))) return 'huawei';
    if (/MiuiBrowser|MIUIBrowser/i.test(s)) return 'xiaomi';
    if (/OPPOBrowser|HeyTapBrowser|vivoBrowser|VivoBrowser/i.test(s)) return 'oppo-vivo';
    if (/EdgA|Edg\//i.test(s) || (/Chrome\//i.test(s) && !/Version\/|SamsungBrowser|UCBrowser|UCWEB/i.test(s))) return 'chrome-android';
    return 'android-other';
  }
  return 'desktop';
}
