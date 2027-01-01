import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { store, useStore, VIEWS, type ViewId } from './store';
import { V5HubTabs, V5HubNav, V5BottomNav } from './components/V5Nav';
import { BrandLogo, Icon, ModalHost, ToastHost, Rich } from './components/ui';
import { LAZY_VIEWS } from './components/LazyView';
import { MobileShellExtras, MobileDesktopHint } from './components/MobileShell';
import { FlyQuotes, QuoteBanner } from './components/QuoteLayer';
import { isMobileOnlyEntry, isMobileShell } from './lib/mobile';
import { StudyView, OutlineView, KbView, FormulaView } from './views/StudyViews';
import { BankView, ExamView, MockView, PapersView } from './views/PracticeViews';
import { FlashView, CollectionView, MapsView, TreeView } from './views/MemoryViews';
import { AboutView, SettingsView } from './views/SystemViews';
import { ResourceView } from './views/ResourceView';
import { VideoView, AnalysisView, WeakView, FavoritesView, RecommendView, ReviewView } from './views/V5Views';
import { PURE_VIEWS, copyText, openExternal, plainInlineText } from './lib/utils';
import { handleLoginClick } from './lib/loginEntry';

declare const __SINGLE_FILE__: boolean;
// 离线单文件必须静态打包全部视图（file:// 无法加载额外 chunk）；Web 走路由懒加载
const STATIC_VIEWS: Record<string, any> = {
  study: StudyView, outline: OutlineView, kb: KbView, formula: FormulaView, videos: VideoView,
  bank: BankView, exam: ExamView, mock: MockView, papers: PapersView, flash: FlashView,
  collection: CollectionView, maps: MapsView, tree: TreeView, resources: ResourceView,
  about: AboutView, settings: SettingsView, analysis: AnalysisView, weak: WeakView,
  favorites: FavoritesView, recommend: RecommendView, review: ReviewView, me: SettingsView
};
const VIEW_COMP: Record<string, any> = __SINGLE_FILE__ ? STATIC_VIEWS : { ...LAZY_VIEWS };

const AUTHOR_QQ = '2720389941';
const QQ_GROUP = '2154084624';
const GITHUB_URL = 'https://github.com/2141724411/math-workbench';

/** v4.5 桌面经典侧栏（回归 V4.4 分组直达结构）：覆盖全部 21 个独立功能视图，不含 V5 聚合 hub 壳 */
const CLASSIC_GROUPS: { name: string; ids: ViewId[] }[] = [
  { name: '学习空间', ids: ['study', 'outline', 'kb', 'formula', 'resources', 'videos'] },
  { name: '训练', ids: ['bank', 'exam', 'mock', 'papers', 'maps', 'flash', 'collection'] },
  { name: '学习分析', ids: ['analysis', 'weak', 'favorites', 'recommend', 'review'] },
  { name: '系统', ids: ['tree', 'about', 'settings'] },
];

function GlobalSearch() {
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); inputRef.current?.focus(); setFocus(true);
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((document.activeElement as HTMLElement)?.tagName || '')) {
        e.preventDefault(); inputRef.current?.focus(); setFocus(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return { questions: [], kb: [], study: [] };
    const questions = store.bundles.qb.questions.filter(x => plainInlineText(x.qAst).toLowerCase().includes(s) || x.kp.toLowerCase().includes(s) || x.id === s).slice(0, 5);
    const kb: { ch: number; sec: number; t: string }[] = [];
    store.bundles.core.kb.forEach((c, ci) => c.secs.forEach((sec, si) => { if (kb.length < 4 && (sec.t.toLowerCase().includes(s) || JSON.stringify(sec.blocks).toLowerCase().includes(s))) kb.push({ ch: ci, sec: si, t: sec.t }); }));
    const study: { chapter: string; secIndex: number; label: string }[] = [];
    store.bundles.core.study.forEach(c => c.sections.forEach((sec, si) => { if (study.length < 4 && (sec.title.toLowerCase().includes(s) || plainInlineText(sec.why).toLowerCase().includes(s))) study.push({ chapter: c.id, secIndex: si, label: `${sec.num} ${sec.title}` }); }));
    return { questions, kb, study };
  }, [q]);

  const hasAny = results.questions.length + results.kb.length + results.study.length > 0;
  const go = (view: ViewId, params: any) => { setQ(''); setFocus(false); store.navigate(view, params); };

  return (
    <div class="global-search">
      <Icon name="search" size={16} />
      <input ref={inputRef} value={q} placeholder="全局搜索知识点、题目…" onInput={e => setQ((e.target as HTMLInputElement).value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 180)} aria-label="全局搜索" />
      <kbd>⌘K</kbd>
      {focus && q.trim() && (
        <div class="search-dropdown">
          {results.study.length > 0 && <div class="sd-group"><div class="sd-title">自学课堂</div>{results.study.map((s, i) => <button key={i} onMouseDown={() => go('study', { chapter: s.chapter, secIndex: s.secIndex })}>{s.label}</button>)}</div>}
          {results.kb.length > 0 && <div class="sd-group"><div class="sd-title">知识库</div>{results.kb.map((s, i) => <button key={i} onMouseDown={() => go('kb', { ch: s.ch, sec: s.sec })}>{s.t}</button>)}</div>}
          {results.questions.length > 0 && <div class="sd-group"><div class="sd-title">题库题目</div>{results.questions.map(s => <button key={s.id} onMouseDown={() => go('bank', { qid: s.id })}>#{s.id} {plainInlineText(s.qAst).slice(0, 38)}</button>)}</div>}
          {!hasAny && <div class="sd-empty">未找到匹配内容</div>}
        </div>
      )}
    </div>
  );
}

function IntroOverlay() {
  const s = useStore();
  if (!s.introOpen) return null;
  return (
    <div class="intro-backdrop">
      <div class="intro-card" role="dialog" aria-modal="true" aria-label="认识数学工作台">
        <button class="intro-close" onClick={() => s.closeIntro()} aria-label="关闭介绍">×</button>
        <div class="intro-hero">
          <BrandLogo size={64} />
          <div>
            <div class="intro-kicker">BECAUSE OF PASSION · MATHEMATICS</div>
            <h1>因为热爱 · 所以数学</h1>
            <p class="muted">数学工作台 v4.6 · 高数 / 线代 / 概率论 · 功能基线同 V5.2</p>
          </div>
        </div>
        <p class="intro-motto">「数学的本质在于它的自由。」 希望这个安静、全离线、没有广告的小工具，能陪你把一道道坎迈过去。</p>
        <div class="guide-grid">
          <div class="guide-item"><b>1 · 自学课堂与洛必达</b><p>第一章已细讲技巧的适用性与多变性，新增 <b>1.5 洛必达法则</b> 专节（七种未定式、失效信号、一题多法）。</p></div>
          <div class="guide-item"><b>2 · 三科知识与刷题闭环</b><p>{s.bundles.qb.questions.length} 道题由 C++ 内核判分；高数、线代、概率论共享错题、收藏和笔记记录，资料与真题同源同步。</p></div>
          <div class="guide-item"><b>3 · 闪卡与模拟考</b><p>{s.bundles.qb.flashDeck.length} 张公式/概念闪卡按间隔重复升级；模拟考场支持真题整卷与智能组卷，进度自动保存，刷新不丢。</p></div>
          <div class="guide-item"><b>4 · 数据安全与离线</b><p>IndexedDB 持久化 + 本地镜像双写，完整兼容旧版 <code>v2_*</code> 数据并支持导出/导入 JSON 备份。</p></div>
        </div>
        <div class="intro-community">
          <div class="gc-t">一起学习、共建题库 · 欢迎加入 QQ 群</div>
          <div class="gc-row">
            <span class="gc-pill">QQ 群 <b>{QQ_GROUP}</b></span>
            <button class="btn sm primary" onClick={async () => { await copyText(QQ_GROUP); store.toast(`群号 ${QQ_GROUP} 已复制`); }}>复制群号</button>
            <span class="gc-pill">团队 QQ <b>{AUTHOR_QQ}</b></span>
            <button class="btn sm" onClick={async () => { await copyText(AUTHOR_QQ); store.toast('团队 QQ 已复制'); }}>复制</button>
          </div>
        </div>
        <div class="intro-actions">
          <button class="btn primary lg" onClick={() => s.closeIntro()}>开始学习之旅 →</button>
          <button class="btn" onClick={async () => { await s.closeIntro(); await store.setSetting('pure', true); store.navigate('kb'); }}>开启纯净专注模式</button>
          <button class="btn subtle" onClick={() => openExternal(GITHUB_URL)}>GitHub 仓库</button>
          <a class="btn subtle about-entry-link" href="./about.html" data-about-entry="intro">了解我们 · 初衷与新人引导 →</a>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const s = useStore();
  const [searchTextTheme] = useState(0);
  if (!s.ready) {
    return (
      <div class="boot-splash error-splash">
        <BrandLogo size={56} />
        <h2>启动遇到问题</h2>
        <p style="max-width:560px;text-align:center;color:var(--tx-2);line-height:1.8">{s.fatalError || '正在初始化…'}</p>
        <div class="boot-fail-actions">
          <button class="btn primary" onClick={() => location.reload()}>重新加载</button>
          <button class="btn" onClick={() => (window as any).__V4_BOOT_CLEAR__?.()}>清除离线缓存并重载</button>
        </div>
      </div>
    );
  }

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [peekSidebar, setPeekSidebar] = useState(false);
  const peekTimerRef = useRef<number | null>(null);
  const edgeArmedRef = useRef(true);
  const clearPeekTimer = () => { if (peekTimerRef.current !== null) { window.clearTimeout(peekTimerRef.current); peekTimerRef.current = null; } };
  const closePeek = () => { clearPeekTimer(); edgeArmedRef.current = false; setPeekSidebar(false); };

  const toggleGroup = (name: string) => setCollapsedGroups(prev => ({ ...prev, [name]: !prev[name] }));
  const collapsedForEdge = Boolean(s.state.settings.sidebarCollapsed);
  useEffect(() => {
    const mobile = isMobileShell();
    if (mobile || !collapsedForEdge) { clearPeekTimer(); setPeekSidebar(false); return; }
    const onMove = (e: MouseEvent) => {
      const x = e.clientX;
      if (x > 18) {
        edgeArmedRef.current = true;
      }
      if (x <= 12) {
        if (edgeArmedRef.current) {
          clearPeekTimer();
          setPeekSidebar(prev => (prev ? prev : true));
        }
        return;
      }
      if (x > 236) {
        setPeekSidebar(prev => {
          if (!prev) return prev;
          if (peekTimerRef.current === null) {
            peekTimerRef.current = window.setTimeout(() => closePeek(), 180);
          }
          return prev;
        });
      } else {
        clearPeekTimer();
      }
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => { window.removeEventListener('mousemove', onMove); clearPeekTimer(); };
  }, [collapsedForEdge]);

  const st = s.state.settings;
  const pure = st.pure;
  const currentMeta = VIEWS.find(v => v.id === s.view) || VIEWS[0];
  const ViewComp = VIEW_COMP[s.view] || VIEW_COMP.study;
  const routeKey = `${s.view}:${JSON.stringify(s.viewParams)}`;
  const dark = document.documentElement.dataset.theme === 'dark';
  const wrongCount = s.state.wrong.length;
  const kbCount = s.bundles.core.kb.reduce((sum: number, c: any) => sum + c.secs.length, 0);
  const outlineCount = s.bundles.core.outline.reduce((sum: number, c: any) => sum + c.items.length, 0);
  const badgeFor = (v: typeof VIEWS[number]) => {
    if (v.id === 'collection') return wrongCount ? String(wrongCount) : '';
    if (pure) return '';
    if (v.id === 'kb') return String(kbCount);
    if (v.id === 'outline') return String(outlineCount);
    if (v.id === 'bank') return String(s.bundles.qb.questions.length);
    if (v.id === 'exam') return String(s.bundles.eb.exams.length);
    if (v.id === 'papers') return String(s.bundles.media.papers.length);
    if (v.id === 'resources') return String(s.bundles.core.resources.length);
    return v.badge || '';
  };

  const mobileShell = isMobileShell();
  const classicDesktop = !mobileShell;
  const classicGroups = CLASSIC_GROUPS
    .map(g => ({ name: g.name, items: g.ids.filter(id => !pure || PURE_VIEWS.includes(id)).map(id => VIEWS.find(v => v.id === id)).filter(Boolean) as typeof VIEWS }))
    .filter(g => g.items.length > 0);

  return (
    <div
      class={`app-shell ${st.sidebarCollapsed ? 'sidebar-collapsed' : ''} ${pure ? 'pure-mode' : ''} ${classicDesktop ? 'desk-classic' : ''}`}
      data-desktop-ui={classicDesktop ? 'classic-v44' : undefined}
    >
      {isMobileOnlyEntry() && <MobileDesktopHint />}
      <div class={`mobile-nav-scrim ${s.mobileNavOpen ? 'show' : ''}`} onClick={() => { s.mobileNavOpen = false; (s as any).emit?.(); }} />

      {st.sidebarCollapsed && peekSidebar && (
        <div class="sb-peek-scrim" aria-hidden="true" onClick={() => closePeek()} />
      )}
      <aside
        class={`sidebar ${s.mobileNavOpen ? 'open' : ''} ${peekSidebar && st.sidebarCollapsed ? 'sb-peek' : ''}`}
        onClick={(e) => {
          if (!st.sidebarCollapsed) return;
          const t = e.target as HTMLElement | null;
          if (t && t.closest && t.closest('[data-nav], button')) {
            if (!t.closest('[data-testid="pin-sidebar-btn"]')) closePeek();
          }
        }}
      >
        <div class="sidebar-brand" onClick={() => {
          if (st.sidebarCollapsed) { closePeek(); void s.setSetting('sidebarCollapsed', false); }
          else s.navigate(pure ? 'kb' : 'study');
        }}>
          <span class="era-brand-logo"><img src="./brand/e-era-logo.jpg" alt="E时代标识" width={38} height={38} /></span>
          <div class="sb-text"><b>E时代数学工作台</b><small>EMOERA · MATH</small></div>
          <button class="icon-btn sb-close" onClick={e => { e.stopPropagation(); s.mobileNavOpen = false; window.dispatchEvent(new Event('v4-force-render')); }}>×</button>
        </div>
        <nav class="sidebar-nav">
          {classicDesktop ? classicGroups.map(g => (
            <div key={g.name} class={`nav-group ${collapsedGroups[g.name] ? 'collapsed' : ''}`}>
              <button type="button" class="nav-group-title" aria-expanded={!collapsedGroups[g.name]} onClick={() => toggleGroup(g.name)}>{g.name}</button>
              {!collapsedGroups[g.name] && g.items.map(v => {
                const badge = badgeFor(v);
                return (
                  <button key={v.id} type="button" class={`nav-item ${s.view === v.id ? 'active' : ''}`} data-nav={v.id} onClick={() => { s.navigate(v.id); if (st.sidebarCollapsed) closePeek(); }} title={v.label}>
                    <Icon name={v.icon} size={18} />
                    <span class="nav-label">{v.label}</span>
                    {badge && <span class="nav-badge">{badge}</span>}
                  </button>
                );
              })}
            </div>
          )) : (
            <>
              <V5HubTabs variant="side" />
              <div class="nav-group">
                <div class="nav-group-title">主导航</div>
                <V5HubNav />
              </div>
              <div class="nav-group v5-side-tabs">
                <div class="nav-group-title">快捷入口</div>
                <V5HubTabs variant="main" />
              </div>
            </>
          )}
        </nav>
        <div class="sidebar-bottom">
          {st.sidebarCollapsed && (
            <button type="button" class="btn sm full-btn" data-testid="pin-sidebar-btn" style={{ marginBottom: 8 }} onClick={() => { closePeek(); void s.setSetting('sidebarCollapsed', false); }}>固定展开侧栏</button>
          )}
          <button class="btn sm full-btn" onClick={() => { if (st.sidebarCollapsed) closePeek(); s.openIntro(); }}>认识工作台 / 加 QQ 群</button>
        </div>
      </aside>

      <div class="main-column">
        <header class="topbar">
          <button class="icon-btn menu-btn" onClick={() => { s.mobileNavOpen = !s.mobileNavOpen; window.dispatchEvent(new Event('v4-force-render')); }} aria-label="打开菜单"><Icon name="menu" /></button>
          {!mobileShell && (
            <button
              type="button"
              class="sb-toggle-btn"
              data-testid="sidebar-toggle-btn"
              aria-label={st.sidebarCollapsed ? '展开桌面侧栏' : '收纳桌面侧栏'}
              aria-pressed={st.sidebarCollapsed}
              title={st.sidebarCollapsed ? '展开侧栏' : '收纳侧栏（左边缘悬停可临时拉出）'}
              onClick={() => {
                if (window.innerWidth <= 860) {
                  s.mobileNavOpen = !s.mobileNavOpen;
                  window.dispatchEvent(new Event('v4-force-render'));
                } else {
                  setPeekSidebar(false);
                  void s.setSetting('sidebarCollapsed', !st.sidebarCollapsed);
                }
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <line x1="9" y1="4" x2="9" y2="20" />
                {st.sidebarCollapsed ? <path d="M12.5 9l3 3-3 3" /> : <path d="M15.5 9l-3 3 3 3" />}
              </svg>
            </button>
          )}
          {mobileShell && !['study', 'bank', 'analysis', 'settings'].includes(s.view) && (
            <button type="button" class="icon-btn m-back-btn" data-testid="m-back-btn" aria-label="返回上一页" onClick={() => s.goBack()}><span aria-hidden="true">←</span></button>
          )}
          {mobileShell && <span class="era-mobile-logo"><img src="./brand/e-era-logo.jpg" alt="E时代" width={24} height={24} /></span>}
          <div class="breadcrumb"><span class="crumb-home">E时代数学工作台</span><span class="sep">/</span><b>{currentMeta.label}</b></div>
          {classicDesktop && <span class="classic-version-tag" data-testid="classic-version-tag" title="经典界面 · 功能基线同 V5.2">v4.6 · 经典界面</span>}
          <GlobalSearch />
          <div class="topbar-actions">
            <button class="btn top-btn" aria-label={dark ? '切换为浅色' : '切换为深色'} title={dark ? '切换为浅色' : '切换为深色'} onClick={() => s.setSetting('theme', dark ? 'light' : 'dark')}><Icon name={dark ? 'sun' : 'moon'} size={16} /> <span class="top-label">{dark ? '浅色' : '深色'}</span></button>
            {s.oidcStatus === 'authenticated' && s.oidcUser ? (
              <button class="btn top-btn oidc-btn oidc-top-btn" title={`已登录：${s.oidcUser.name || s.oidcUser.sub}`} onClick={() => s.oidcLogout()}>
                <Icon name="check" size={15} /> <span class="top-label">{s.oidcUser.name || 'E时代用户'} · 退出</span>
              </button>
            ) : (
              <button class="btn top-btn oidc-btn oidc-top-btn" title="使用 E时代通行证 登录（可选）" onClick={() => handleLoginClick()}>
                <span class="top-label">E时代通行证登录</span>
              </button>
            )}
          </div>
        </header>

        {s.updateReady && (
          <div class="update-banner" role="status">
            <span>新版本已下载完毕（不会在答题中途自动刷新）。</span>
            <button class="btn primary sm" onClick={() => s.applySwUpdate()}>立即更新</button>
            <button class="btn sm subtle" onClick={() => { s.updateReady = false; s.emit(); }}>稍后</button>
          </div>
        )}

        <main class="main-content" id="main-content">
          <QuoteBanner />
          <MobileShellExtras />
          {!classicDesktop && <V5HubTabs />}
          <div class="view-stage" key={routeKey}>
            {__SINGLE_FILE__ && ViewComp ? (() => { const C = ViewComp; return <C />; })() : (ViewComp ? <ViewComp viewKey={routeKey} /> : null)}
          </div>
          <nav class="era-site-footer" aria-label="站点链接">
            <span class="era-footer-tagline">E时代 · 科技创新，连接未来</span>
            <span class="era-footer-links">
              <button class="link-btn" onClick={() => s.navigate('about')}>关于我们</button>
              <button class="link-btn" onClick={() => s.openModal({
                title: '更新日志',
                render: (close) => (
                  <div style="line-height:1.9;color:var(--tx-2)">
                    <p style="margin:0 0 10px"><b>v4.7 · 界面与体验</b>：一键自检中心、E时代视觉与品牌标识、手机题库首屏直接作答、设置页精简。</p>
                    <p style="margin:0 0 10px"><b>v4.6 · 内容与内核</b>：1833 题（含宋浩线代 159 题、浙大高数 OCR 34 题）与 26 套真题同步，修复公式解析残缺，启动看门狗与超时兜底。</p>
                    <p style="margin:0"><b>v4.5 · 手机专属版</b>：单题一屏、手势切题、离线缓存与图文安装指引。</p>
                    <div style="margin-top:16px"><button class="btn primary sm" onClick={close}>知道了</button></div>
                  </div>
                )
              })}>更新日志</button>
              <button class="link-btn" onClick={() => s.navigate('about')}>技术支持</button>
              {!__SINGLE_FILE__ && <a class="link-btn" href="./download.html" data-testid="download-page-link">安卓安装包</a>}
              <button class="link-btn" onClick={async () => { const ok = await copyText(QQ_GROUP); s.toast(`意见反馈 QQ 群 ${QQ_GROUP}${ok ? ' 已复制' : ''}`); }}>意见反馈</button>
            </span>
          </nav>
        </main>

        <footer class="status-footer">
          <div class="sf-left">
            <span class="offline-dot" /> <span>本地离线内核就绪</span>
            <span class="sf-sep">·</span><span>掌握 {st ? s.stats.masteredCount : 0}/{outlineCount}</span>
            <span class="sf-sep">·</span><span>已练 {s.stats.done}/{s.stats.totalQ}</span>
          </div>
          <div class="sf-right">
            <button class="link-btn" onClick={async () => { await copyText(QQ_GROUP); s.toast(`QQ 群 ${QQ_GROUP} 已复制`); }}>QQ 群 {QQ_GROUP}</button>
            <span class="sf-sep">·</span><span>高数 · 线代 · 概率</span><span class="sf-sep">·</span><span>math developer（数学开发者）团队</span>
          </div>
        </footer>
      </div>

      <V5BottomNav />

      <FlyQuotes />
      <IntroOverlay />
      <ModalHost />
      <ToastHost />
    </div>
  );
}
