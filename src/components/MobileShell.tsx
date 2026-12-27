/**
 * V5.2 手机端网页专属：仅手机壳生效的附加能力
 * - 安装到手机桌面（beforeinstallprompt / iOS 图文指引）
 * - 离线提示条
 * - 左边缘右滑返回
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { store } from '../store';
import { isMobileShell, isStandaloneMode, MOBILE_INSTALL_DISMISS_KEY } from '../lib/mobile';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function MobileShellExtras() {
  const shell = isMobileShell();
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [installEvt, setInstallEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem(MOBILE_INSTALL_DISMISS_KEY) === '1'; } catch { return false; }
  });
  const [guideOpen, setGuideOpen] = useState(false);
  const [standalone, setStandalone] = useState<boolean>(() => isStandaloneMode());

  // 在线/离线 + 安装事件
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const onInstalled = () => { setStandalone(true); setInstallEvt(null); };
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // 左边缘右滑返回（只从屏幕最左侧 28px 起手，横向位移 ≥ 70px）
  const touchRef = useRef<{ x: number; y: number; t: number } | null>(null);
  useEffect(() => {
    if (!shell) return;
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { touchRef.current = null; return; }
      const t = e.touches[0];
      if (t.clientX > 28) { touchRef.current = null; return; }
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') { touchRef.current = null; return; }
      touchRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
    };
    const onEnd = (e: TouchEvent) => {
      const st = touchRef.current; touchRef.current = null;
      if (!st || !e.changedTouches.length) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - st.x;
      const dy = Math.abs(t.clientY - st.y);
      const dt = Date.now() - st.t;
      if (dx >= 70 && dy <= 60 && dt <= 600) {
        try { store.goBack(); } catch { /* ignore */ }
      }
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
    };
  }, [shell]);

  if (!shell) return null;

  const canInstall = !standalone && !dismissed && location.protocol !== 'file:';
  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(MOBILE_INSTALL_DISMISS_KEY, '1'); } catch { /* ignore */ }
  };
  const startInstall = async () => {
    if (!installEvt) { setGuideOpen(true); return; }
    try {
      await installEvt.prompt();
      await installEvt.userChoice;
    } catch { /* ignore */ }
    setInstallEvt(null);
  };

  return (
    <>
      {!online && (
        <div class="m-offline-bar" role="status" data-testid="m-offline-bar">
          <b>离线模式</b>
          <span>已缓存内容仍可使用，学习记录保存在本机，联网后自动补传。</span>
        </div>
      )}
      {canInstall && (
        <div class="m-install-banner" data-testid="m-install-banner">
          <div class="m-install-text">
            <b>安装到手机桌面</b>
            <small>像 App 一样全屏打开，断网也能学</small>
          </div>
          <button type="button" class="btn primary sm" data-testid="m-install-btn" onClick={startInstall}>安装</button>
          <button type="button" class="m-install-close" aria-label="暂不安装" data-testid="m-install-close" onClick={dismiss}>×</button>
        </div>
      )}
      {guideOpen && (
        <div class="m-sheet-backdrop" role="dialog" aria-modal="true" aria-label="添加到主屏幕" onClick={() => setGuideOpen(false)}>
          <div class="m-sheet" onClick={e => e.stopPropagation()}>
            <div class="m-sheet-head">
              <b>把数学工作台装到手机桌面</b>
              <button type="button" class="m-sheet-close" aria-label="关闭" onClick={() => setGuideOpen(false)}>×</button>
            </div>
            <div class="m-sheet-body">
              <p class="m-sheet-tip">安装后从桌面图标进入，无浏览器地址栏，全屏更专注，离线也能刷题。</p>
              <div class="m-guide-step"><b>iPhone / iPad · Safari</b><span>点底部「分享」<b>⎙</b> → 选「添加到主屏幕」→ 右上角「添加」。</span></div>
              <div class="m-guide-step"><b>Android · Chrome / Edge</b><span>点右上角菜单 <b>⋮</b> →「添加到主屏幕」或「安装应用」→ 确认。</span></div>
              <div class="m-guide-step"><b>部分国产浏览器</b><span>菜单里找「添加到桌面 / 添加到主屏幕」；若没有，可用系统浏览器或 Chrome 打开本页。</span></div>
            </div>
            <div class="m-sheet-actions">
              <button type="button" class="btn primary full-btn" onClick={() => setGuideOpen(false)}>知道了</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** 手机专属预览提示（仅 mobile.html 在宽屏打开时可见，样式用媒体查询控制显隐） */
export function MobileDesktopHint() {
  return (
    <div class="m-desktop-hint" data-testid="m-desktop-hint">
      <span>📱 手机专属版预览 · 用手机打开体验最佳</span>
      <a href="./index.html">桌面版 →</a>
    </div>
  );
}
