/**
 * 手机端网页专属附加能力（v4.5 焕新）
 * - 安装到手机桌面：接 installPrompt 全局单例（早到事件不丢、loading/超时/异常有反馈）
 * - 分流图文安装指南：内联 SVG 示意图、复制链接三级降级、微信/国产浏览器专项指引
 * - 离线提示条；返回交互改为「顶栏显式返回 + 系统返回手势」（移除屏幕边缘自定义滑动返回，避免与安卓系统返回手势冲突）
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { store } from '../store';
import { isMobileShell, MOBILE_INSTALL_DISMISS_KEY } from '../lib/mobile';
import {
  useInstallState, requestInstall, openInstallGuide, closeInstallGuide,
  detectBrowserKind, type BrowserGuideKind,
} from '../lib/installPrompt';

declare const __SINGLE_FILE__: boolean;

interface GuideCard { key: string; kind: BrowserGuideKind; title: string; lines: string[] }

function buildGuideCards(): { cards: GuideCard[]; currentKey: string } {
  const current = detectBrowserKind();
  const all: GuideCard[] = [
    {
      key: 'wechat', kind: 'wechat', title: '微信 / QQ 内打开',
      lines: [
        '当前在应用内网页中，无法直接安装到桌面。',
        '点右上角「⋯」→ 选「在浏览器打开」（或复制链接粘贴到系统浏览器）。',
        '用 Chrome / 系统浏览器打开后，再点页面上的「安装」或浏览器菜单安装。',
      ],
    },
    {
      key: 'chrome-android', kind: 'chrome-android', title: '安卓 Chrome / Edge',
      lines: [
        '弹出一键安装时：直接点「安装」按钮，在系统确认框点「安装」即可。',
        '没有一键弹窗时：点浏览器菜单（Chrome 通常在右上角 ⋮，部分版本在底部工具栏）→ 选「安装应用」或「添加到主屏幕」→ 确认。',
        '若菜单只有「添加到主屏幕」：添加后从桌面图标打开，认准无地址栏全屏；若仍带地址栏，换 Chrome 重试。',
      ],
    },
    {
      key: 'huawei', kind: 'huawei', title: '华为 / 荣耀浏览器',
      lines: [
        '点屏幕底部菜单（或右上角 ⋮ / 四点图标）→ 找「添加至桌面」「添加到主屏幕」或「安装应用」。',
        '注意：华为/荣耀自带浏览器部分版本不弹一键安装框，或「添加至桌面」呈灰色；若找不到、灰色，或装完打开仍带地址栏，推荐点下方「复制当前链接」到 Chrome / Edge 打开后安装。',
      ],
    },
    {
      key: 'xiaomi', kind: 'xiaomi', title: '小米 / 红米浏览器',
      lines: [
        '点底部菜单（三道横线 ≡）→ 找「添加到桌面」或「安装应用」。',
        '若点了没反应：进手机「设置 → 应用设置 → 浏览器 → 权限管理」，允许「创建桌面快捷方式 / 桌面快捷方式」权限后重试。',
      ],
    },
    {
      key: 'oppo-vivo', kind: 'oppo-vivo', title: 'OPPO / vivo 浏览器',
      lines: [
        '点底部菜单 ≡ → 找「添加到桌面 / 添加至主屏幕 / 安装应用」。',
        '若添加后打开带地址栏，说明生成的是普通网页快捷方式，建议复制链接到 Chrome / Edge 安装完整应用。',
      ],
    },
    {
      key: 'android-other', kind: 'android-other', title: '其他安卓浏览器（通用兜底）',
      lines: [
        '先在浏览器菜单（底部 ≡ 或右上角 ⋮）里找「添加至桌面 / 添加到主屏幕 / 安装应用」。',
        '怎么都找不到时：点下方「复制当前链接」→ 打开手机上的 Chrome、Edge 或系统自带浏览器 → 粘贴地址栏打开 → 再安装。',
      ],
    },
    {
      key: 'ios-safari', kind: 'ios-safari', title: 'iPhone / iPad · Safari',
      lines: [
        '点底部工具栏的「分享」图标 ⎙（方框带向上箭头）。',
        '在分享菜单里下滑选「添加到主屏幕」→ 点右上角「添加」。',
      ],
    },
    {
      key: 'ios-other', kind: 'ios-other', title: 'iPhone / iPad · 其他浏览器',
      lines: [
        '点下方「复制当前链接」，打开 Safari 粘贴到地址栏进入。',
        '再按 Safari 的「分享 ⎙ → 添加到主屏幕」操作。',
      ],
    },
  ];
  const matchKey = current === 'desktop' ? 'chrome-android' : current;
  const cur = all.find(c => c.key === matchKey) || all[1];
  const rest = all.filter(c => c.key !== cur.key);
  return { cards: [cur, ...rest], currentKey: cur.key };
}

function GuideDiagrams() {
  return (
    <div class="m-guide-diagrams" aria-label="安装菜单位置示意图">
      <div class="m-dia-card">
        <svg viewBox="0 0 160 96" role="img" aria-label="浏览器右上角菜单示意图" style="width:100%;height:auto;display:block">
          <rect x="4" y="4" width="152" height="88" rx="10" fill="var(--panel-2)" stroke="var(--border)" />
          <rect x="12" y="12" width="104" height="16" rx="5" fill="var(--panel)" stroke="var(--border)" />
          <circle cx="144" cy="14" r="1.8" fill="currentColor" /><circle cx="144" cy="19" r="1.8" fill="currentColor" /><circle cx="144" cy="24" r="1.8" fill="currentColor" />
          <rect x="62" y="30" width="88" height="52" rx="8" fill="var(--panel)" stroke="var(--accent)" stroke-width="1.5" />
          <text x="70" y="47" font-size="10" fill="var(--tx-2)">刷新 / 收藏</text>
          <rect x="65" y="53" width="82" height="24" rx="5" fill="var(--accent-dim)" />
          <text x="70" y="69" font-size="10" font-weight="700" fill="var(--accent)">安装应用/加桌面</text>
        </svg>
        <small>① 右上角 ⋮ 菜单（示意图）</small>
      </div>
      <div class="m-dia-card">
        <svg viewBox="0 0 160 96" role="img" aria-label="浏览器底部工具栏菜单示意图" style="width:100%;height:auto;display:block">
          <rect x="4" y="4" width="152" height="88" rx="10" fill="var(--panel-2)" stroke="var(--border)" />
          <rect x="14" y="56" width="132" height="22" rx="6" fill="var(--panel)" stroke="var(--accent)" stroke-width="1.5" />
          <rect x="52" y="59" width="66" height="16" rx="4" fill="var(--accent-dim)" />
          <text x="57" y="70" font-size="9" font-weight="700" fill="var(--accent)">添加至桌面</text>
          <rect x="10" y="80" width="140" height="10" rx="4" fill="var(--panel)" stroke="var(--border)" />
          <text x="22" y="88" font-size="7.5" fill="var(--tx-3)">←   →   ☰ 菜单   □   ⋮</text>
        </svg>
        <small>② 底部工具栏菜单（示意图）</small>
      </div>
      <div class="m-dia-card">
        <svg viewBox="0 0 160 96" role="img" aria-label="iPhone Safari 分享按钮示意图" style="width:100%;height:auto;display:block">
          <rect x="4" y="4" width="152" height="88" rx="10" fill="var(--panel-2)" stroke="var(--border)" />
          <rect x="20" y="12" width="120" height="52" rx="6" fill="var(--panel)" stroke="var(--border)" />
          <rect x="42" y="24" width="76" height="30" rx="5" fill="var(--accent-dim)" stroke="var(--accent)" />
          <text x="50" y="43" font-size="10" font-weight="700" fill="var(--accent)">添加到主屏幕</text>
          <rect x="10" y="72" width="140" height="16" rx="4" fill="var(--panel)" />
          <path d="M76 84 V74 M72 77 L76 73 L80 77 M71 81 V85 H81 V81" stroke="var(--accent)" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" />
          <text x="90" y="84" font-size="8.5" fill="var(--tx-2)">← 点底部分享 ⎙</text>
        </svg>
        <small>③ iPhone 底部分享（示意图）</small>
      </div>
    </div>
  );
}

async function copyLinkWithFallback(url: string): Promise<{ ok: boolean; manual: boolean; text: string }> {
  if (!url) return { ok: false, manual: true, text: '请手动复制当前地址栏链接' };
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
      return { ok: true, manual: false, text: '已复制链接，到 Chrome / 系统浏览器粘贴打开即可安装' };
    }
  } catch { /* 进入降级 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, url.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) return { ok: true, manual: false, text: '已复制链接（兼容模式），可到系统浏览器粘贴打开' };
  } catch { /* 进入手动复制 */ }
  return { ok: false, manual: true, text: '自动复制受限，请长按或全选下方链接手动复制' };
}

export function MobileInstallGuideSheet() {
  const st = useInstallState();
  const [copyMsg, setCopyMsg] = useState('');
  const [manualLink, setManualLink] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!st.guideOpen) { setCopyMsg(''); setManualLink(null); }
  }, [st.guideOpen]);

  useEffect(() => {
    if (manualLink && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [manualLink]);

  if (!st.guideOpen) return null;

  const { cards, currentKey } = buildGuideCards();
  const canonicalUrl = `${location.origin}${location.pathname.replace(/index\.html$/, 'mobile.html')}`;

  const onCopy = async () => {
    const r = await copyLinkWithFallback(canonicalUrl);
    setCopyMsg(r.text);
    setManualLink(r.manual ? canonicalUrl : null);
  };

  return (
    <div class="m-sheet-backdrop" role="dialog" aria-modal="true" aria-label="添加到主屏幕" data-testid="m-install-guide" onClick={() => closeInstallGuide()}>
      <div class="m-sheet" onClick={e => e.stopPropagation()}>
        <div class="m-sheet-head">
          <b>把数学工作台装到手机桌面</b>
          <button type="button" class="m-sheet-close" aria-label="关闭安装指南" onClick={() => closeInstallGuide()}>×</button>
        </div>
        <div class="m-sheet-body">
          <p class="m-sheet-tip">安装后从桌面图标进入，无浏览器地址栏，全屏更专注，离线也能刷题。已按你的浏览器把最相关的方法排在最前，其余方法也可参考。</p>
          {st.notice && <p class="m-guide-notice" role="status" data-testid="m-guide-notice">{st.notice}</p>}
          <GuideDiagrams />
          <small class="m-dia-caption">示意图，以你浏览器实际菜单为准</small>
          <div class="m-guide-cards">
            {cards.map((c, idx) => (
              <div key={c.key} class={`m-guide-card ${c.key === currentKey ? 'is-current' : ''}`} data-guide-kind={c.kind} data-current={c.key === currentKey ? '1' : '0'}>
                <div class="m-guide-card-title">
                  <b>{c.title}</b>
                  {idx === 0 && <span class="m-guide-current-badge">{c.key === currentKey && detectBrowserKind() !== 'desktop' ? '当前浏览器' : '推荐优先'}</span>}
                </div>
                {c.lines.map((ln, i) => <p key={i}>{ln}</p>)}
              </div>
            ))}
          </div>
          {copyMsg && <p class="m-copy-feedback" role="status" data-testid="m-copy-feedback">{copyMsg}</p>}
          {manualLink !== null && (
            <input ref={inputRef} class="m-copy-input input" data-testid="m-copy-input" readOnly value={manualLink} onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} aria-label="手动复制链接" />
          )}
        </div>
        <div class="m-sheet-actions">
          <button type="button" class="btn primary full-btn" data-testid="m-copy-link" onClick={() => { void onCopy(); }}>复制当前链接</button>
          <div class="m-sheet-action-row">
            <button type="button" class="btn" data-testid="m-retry-install" disabled={!st.hasPrompt || st.busy} onClick={() => { void requestInstall(); }}>{st.busy ? '正在请求安装…' : '重新尝试系统安装'}</button>
            <button type="button" class="btn subtle" data-testid="m-guide-close" onClick={() => closeInstallGuide()}>我知道了</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 常驻入口（放在「我的 / 设置备份」页，关闭首页横幅后仍能随时安装或查看指南） */
export function MobileInstallEntry() {
  const st = useInstallState();
  if (typeof window === 'undefined') return null;
  if (location.protocol === 'file:' || __SINGLE_FILE__) return null;
  if (!isMobileShell()) return null;

  return (
    <div class="card set-card wide-set m-install-entry" data-testid="m-install-entry">
      <h3>安装到手机桌面</h3>
      {st.installed ? (
        <p class="muted" style="margin:0;font-size:13px">✓ 已安装到桌面，可从桌面「数学工作台」图标直接打开（全屏、支持离线）。</p>
      ) : (
        <>
          <p class="muted" style="margin:0;font-size:13px;line-height:1.6">装到桌面后像 App 一样全屏打开，断网也能刷题。每个按钮都有明确提示，不会点了没反应。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn sm primary" data-testid="m-entry-install-btn" disabled={st.busy} onClick={() => { void requestInstall(); }}>{st.busy ? '正在请求安装…' : (st.hasPrompt ? '一键安装到桌面' : '安装到手机桌面')}</button>
            <button type="button" class="btn sm" data-testid="m-entry-guide-btn" onClick={() => openInstallGuide()}>查看图文安装方法</button>
          </div>
          {st.notice && <p class="m-entry-notice" role="status" data-testid="m-entry-notice">{st.notice}</p>}
        </>
      )}
      <p style="margin:10px 0 0;font-size:13px;line-height:1.6"><a href="./download.html" data-testid="m-apk-download-link" style="color:var(--accent);text-decoration:underline">下载安卓安装包（候选包 · 待真机验收）</a></p>
    </div>
  );
}

export function MobileShellExtras() {
  const st = useInstallState();
  const shell = isMobileShell();
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try { return localStorage.getItem(MOBILE_INSTALL_DISMISS_KEY) === '1'; } catch { return false; }
  });

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // 软键盘弹出时把当前输入框滚进可视区
  useEffect(() => {
    if (!shell || !window.visualViewport) return;
    let timer: any = null;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const el = document.activeElement as HTMLElement | null;
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && window.visualViewport && window.visualViewport.height < window.innerHeight - 120) {
          try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* ignore */ }
        }
      }, 120);
    };
    window.visualViewport.addEventListener('resize', onResize);
    return () => { clearTimeout(timer); window.visualViewport?.removeEventListener('resize', onResize); };
  }, [shell]);

  if (!shell) return null;

  // 安装横幅只在首页出现；刷题等视图不占首屏空间（设置页仍有常驻安装入口）
  const canInstall = !st.installed && !dismissed && location.protocol !== 'file:' && store.view === 'study';
  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(MOBILE_INSTALL_DISMISS_KEY, '1'); } catch { /* ignore */ }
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
            <small>{st.hasPrompt ? '可一键安装，像 App 一样全屏打开' : '全屏打开、断网可用，按图文指引 1 分钟装好'}</small>
          </div>
          <button type="button" class="btn primary sm m-install-btn" data-testid="m-install-btn" disabled={st.busy} onClick={() => { void requestInstall(); }}>{st.busy ? '正在请求安装…' : (st.hasPrompt ? '安装' : '去安装')}</button>
          <button type="button" class="m-install-close" aria-label="暂不安装" data-testid="m-install-close" onClick={dismiss}>×</button>
        </div>
      )}
      {canInstall && st.notice && !st.guideOpen && (
        <div class="m-install-inline-note" role="status" data-testid="m-install-inline-note">{st.notice}</div>
      )}
      <MobileInstallGuideSheet />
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
