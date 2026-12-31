import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { createCoreClient, type CoreClient } from './core/client';
declare const __SINGLE_FILE__: boolean;
import { loadBundles } from './core/client';
import { loadInitialState, persistSnapshot, persistSyncFallback } from './core/persistence';
import type { AppState, AppSettings, Bundles, StatsResult } from './types';
import { PURE_VIEWS, downloadJson } from './lib/utils';
import { readMigrationReport } from './core/persistence';
import { API_ENDPOINTS } from './lib/oidc';
import { parseViewHash, buildViewHash } from './core/vanilla/hash-route.mjs';
import { resolveRoute } from './core/vanilla/v5-route.mjs';
import { probeCloud, backupToCloud as apiCloudBackup, restoreFromCloud as apiCloudRestore } from './lib/cloudSync';
import { flushOutboxWithBackoff } from './lib/progressSync';
import { addStudySeconds } from './lib/progressStore';

export type ViewId =
  | 'learn' | 'practice' | 'analysis' | 'me'
  | 'videos' | 'weak' | 'favorites' | 'recommend' | 'review'
  | 'study' | 'outline' | 'kb' | 'formula' | 'resources' | 'bank' | 'exam' | 'mock' | 'papers'
  | 'maps' | 'flash' | 'collection' | 'tree' | 'about' | 'settings';

export interface ViewMeta { id: ViewId; label: string; icon: string; group: string; badge?: string }

export const VIEWS: ViewMeta[] = [
  { id: 'learn', label: '学习', icon: 'book', group: '主导航' },
  { id: 'practice', label: '练习', icon: 'pen', group: '主导航' },
  { id: 'analysis', label: '分析', icon: 'chart', group: '主导航' },
  { id: 'me', label: '我的', icon: 'user', group: '主导航' },
  { id: 'study', label: '自学课堂', icon: 'book', group: '学习空间' },
  { id: 'outline', label: '考点梳理', icon: 'list', group: '学习空间' },
  { id: 'kb', label: '知识手册', icon: 'book2', group: '学习空间' },
  { id: 'formula', label: '公式速查', icon: 'grid', group: '学习空间' },
  { id: 'resources', label: '资料中心', icon: 'paper', group: '学习空间' },
  { id: 'bank', label: '题库练习', icon: 'pen', group: '训练' },
  { id: 'exam', label: '期末真题', icon: 'file', group: '训练' },
  { id: 'mock', label: '模拟考场', icon: 'clock', group: '训练', badge: 'NEW' },
  { id: 'papers', label: '真题原卷', icon: 'paper', group: '训练' },
  { id: 'maps', label: '讲义导图', icon: 'map', group: '训练' },
  { id: 'flash', label: '闪卡速记', icon: 'cards', group: '训练' },
  { id: 'collection', label: '错题收藏', icon: 'bookmark', group: '训练' },
  { id: 'tree', label: '解题导图', icon: 'tree', group: '系统' },
  { id: 'about', label: '关于我们', icon: 'user', group: '系统' },
  { id: 'settings', label: '设置备份', icon: 'settings', group: '系统' },
  { id: 'videos', label: '视频讲解', icon: 'play', group: '学习' },
  { id: 'weak', label: '薄弱点', icon: 'target', group: '分析' },
  { id: 'favorites', label: '我的收藏', icon: 'star', group: '分析' },
  { id: 'recommend', label: '推荐练习', icon: 'spark', group: '分析' },
  { id: 'review', label: '复习计划', icon: 'clock', group: '分析' }
];

/** 4 个一级入口 */
export const MAIN_NAV: { id: ViewId; label: string; icon: string }[] = [
  { id: 'learn', label: '学习', icon: 'book' },
  { id: 'practice', label: '练习', icon: 'pen' },
  { id: 'me', label: '我的', icon: 'user' }
];

/** V5 一级入口与二级页签 */
export const VIEW_TABS: Record<string, { id: string; label: string; view: ViewId }[]> = {
  learn: [
    { id: 'course', label: '课程', view: 'study' },
    { id: 'kb', label: '知识手册', view: 'kb' },
    { id: 'formula', label: '公式速查', view: 'formula' },
    { id: 'video', label: '视频讲解', view: 'videos' },
    { id: 'resources', label: '资料', view: 'resources' },
    { id: 'outline', label: '考点清单', view: 'outline' },
    { id: 'maps', label: '讲义导图', view: 'maps' },
    { id: 'tree', label: '解题导图', view: 'tree' }
  ],
  practice: [
    { id: 'bank', label: '题库', view: 'bank' },
    { id: 'exam', label: '真题', view: 'exam' },
    { id: 'mock', label: '模考', view: 'mock' },
    { id: 'papers', label: '原卷', view: 'papers' },
    { id: 'flash', label: '闪卡', view: 'flash' }
  ],
  analysis: [
    { id: 'overview', label: '概览', view: 'analysis' },
    { id: 'weak', label: '薄弱点', view: 'weak' },
    { id: 'wrong', label: '错题本', view: 'collection' },
    { id: 'fav', label: '收藏', view: 'favorites' },
    { id: 'recommend', label: '推荐练习', view: 'recommend' },
    { id: 'review', label: '复习计划', view: 'review' }
  ],
  me: [
    { id: 'account', label: '账号与同步', view: 'settings' },
    { id: 'appearance', label: '外观与专注', view: 'settings' },
    { id: 'backup', label: '数据与备份', view: 'settings' },
    { id: 'about', label: '关于', view: 'about' }
  ]
};

/** 新一级入口下的默认二级视图 */
export const HUB_DEFAULT: Record<string, ViewId> = { learn: 'study', practice: 'bank', analysis: 'analysis', me: 'settings' };

const LEGACY_ALIAS: Record<string, ViewId> = {
  study: 'learn', kb: 'learn', formula: 'learn', resources: 'learn', outline: 'learn', maps: 'learn', tree: 'learn', videos: 'learn',
  bank: 'practice', exam: 'practice', mock: 'practice', papers: 'practice', flash: 'practice',
  collection: 'analysis', analysis: 'analysis', weak: 'analysis', favorites: 'analysis', recommend: 'analysis', review: 'analysis',
  settings: 'me', about: 'me'
};

/** 把旧 hash / 旧 ViewId 映射到 V5 一级入口（保留原始目标到 viewParams.legacyView） */
export function toV5View(id: string): { view: ViewId; legacy?: string } {
  if (HUB_DEFAULT[id]) return { view: id as ViewId };
  const hub = LEGACY_ALIAS[id];
  if (hub) return { view: hub, legacy: id };
  return { view: 'learn', legacy: id };
}

export interface ModalSpec {
  title: string;
  render: (close: () => void) => ComponentChildren;
  wide?: boolean;
  xl?: boolean;
  bodyClass?: string;
  onClose?: () => void;
}

export interface ToastSpec { id: number; text: string; kind: 'ok' | 'err' | 'info' }

class AppStore {
  core!: CoreClient;
  bundles!: Bundles;
  state!: AppState;
  stats!: StatsResult;
  ready = false;
  fatalError = '';
  loadSource = '';
  storageOk = true;

  view: ViewId = 'study';
  viewParams: Record<string, any> = {};
  navStack: { view: ViewId; params: Record<string, any> }[] = [];
  mobileNavOpen = false;
  introOpen = false;
  modal: ModalSpec | null = null;
  toasts: ToastSpec[] = [];
  updateReady = false;
  swRegistration: ServiceWorkerRegistration | null = null;
  /** E时代通行证 OIDC 登录状态（可选功能；未部署后端时为 unavailable，不影响本地功能） */
  oidcStatus: 'idle' | 'checking' | 'authenticated' | 'anonymous' | 'unavailable' = 'idle';
  cloudSupported = false;
  cloudLoggedIn = false;
  cloudBusy = false;
  cloudLatestRev: number | null = null;
  oidcUser: { sub: string; name: string | null; email: string | null; picture: string | null } | null = null;
  oidcError = '';

  private listeners = new Set<() => void>();
  private saveTimer: any = null;
  // v4.5：以浏览器 history.state 为事实来源的路由栈（指针式内存镜像，back/forward 双向对齐）
  private routeSeq = 1;
  private currentSeq = 1;
  private navTrail: { seq: number; view: ViewId; params: Record<string, any>; root: boolean }[] = [];
  private navTrailIndex = 0;
  private skipNextHashFor: string | null = null;
  private scrollPositions = new Map<number, number>();
  private backInFlight = false;
  private backLockTimer: any = null;
  private routeBound = false;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  emit() {
    window.__v4Route = { view: this.view, params: this.viewParams, transport: this.core?.transport || 'none' };
    for (const fn of this.listeners) fn();
  }

  async init() {
    let legacyMockReset = false;
    const stage = (key: string, text: string) => {
      (window as any).__V4_BOOT_STAGE__ = key;
      (window as any).__V4_BOOT_SET__?.(text, '');
    };
    try {
      stage('core', '正在启动 C++20 数学内核与 KaTeX 渲染引擎…');
      this.core = await createCoreClient();
      stage('bundles', '正在载入题库、知识库与资料中心…');
      this.bundles = await loadBundles();
      await this.core.call('setContent', { questions: this.bundles.core.questionsMeta, dedupAlias: this.bundles.qb.dedupAlias || {} });
      stage('state', '正在恢复本机学习进度…');
      const out = await loadInitialState(this.core);
      // 题库查重：快照恢复后做一次幂等映射清洗，确保旧版本遗留的被删重复题 id 回流时被正确合并
      const remapOut = await this.core.call<{ changed: boolean }>('remapQuestionIds', { alias: this.bundles.qb.dedupAlias || {} }).catch(() => ({ changed: false }));
      this.state = await this.core.call<AppState>('getState');
      // 旧版中途存档的 qs 是 {q,options,solution,answer}，与 V4 AST 题目结构不同，不强行恢复空白卷
      const ms = this.state.mocksave as any;
      if (ms && (!Array.isArray(ms.qs) || (ms.qs.length > 0 && !Array.isArray(ms.qs[0]?.qAst)))) {
        await this.core.call('clearMockSave');
        this.state = await this.core.call<AppState>('getState');
        legacyMockReset = true;
      }
      this.stats = await this.core.call<StatsResult>('stats');
      this.loadSource = out.source;
      if (out.source === 'legacy' || remapOut.changed) {
        persistSnapshot(this.state);
      }
      this.applySettings();
      this.applyInitialRouteFromHash();
      if (this.state.settings.pure && !PURE_VIEWS.includes(this.view)) this.view = 'kb';
      this.introOpen = !this.state.settings.introSeen;
      this.setupRouteHistory();
      window.addEventListener('beforeunload', () => persistSyncFallback(this.state));
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistSnapshot(this.state); else if (this.oidcStatus === 'authenticated') flushOutboxWithBackoff().catch(() => {}); });
      this.setupBackBridge();
      this.ready = true;
      (window as any).__V4_READY__ = true;
      (window as any).__V4_BOOT_STAGE__ = 'ready';
      this.emit();
      if (out.source === 'legacy' || remapOut.changed) persistSnapshot(this.state);
      if (legacyMockReset) setTimeout(() => this.toast('旧版学习记录已迁移；进行中的旧版模考卷已重置，请重新开考', 'info'), 500);
      this.setupServiceWorker();
      this.refreshOidc();
      // 学习时长心跳：页面可见且近 30 秒有交互才计，每 30 秒累计一次
      this.startStudyHeartbeat();
    } catch (e: any) {
      this.fatalError = String(e?.message || e);
      this.ready = false;
      (window as any).__V4_BOOT_STAGE__ = 'error';
      (window as any).__V4_BOOT_FAIL__?.(this.fatalError);
      this.emit();
      throw e;
    }
  }

  private lastInteractAt = Date.now();
  private heartbeatStarted = false;
  private startStudyHeartbeat() {
    if (this.heartbeatStarted) return;
    this.heartbeatStarted = true;
    const mark = () => { this.lastInteractAt = Date.now(); };
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => window.addEventListener(ev, mark, { passive: true }));
    setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - this.lastInteractAt > 30000) return;
      addStudySeconds(30).catch(() => {});
    }, 30000);
  }

  private applyInitialRouteFromHash() {
    const h = parseViewHash(location.hash, VIEWS.map(v => v.id));
    if (h) {
      const r = resolveRoute(h);
      this.view = (r.legacy ? r.view : h) as ViewId;
      this.viewParams = r.legacy ? { legacyView: r.legacy } : {};
    }
  }

  private setupRouteHistory() {
    if (this.routeBound) return;
    this.routeBound = true;
    const seq = 1;
    this.routeSeq = seq; this.currentSeq = seq;
    this.navTrail = [{ seq, view: this.view, params: { ...this.viewParams }, root: true }];
    this.navTrailIndex = 0;
    try {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      history.replaceState({ mwRoute: 1, seq, view: this.view, params: this.viewParams, navDepth: 0, root: true }, '', location.href);
    } catch { /* ignore */ }
    window.addEventListener('popstate', (e: PopStateEvent) => this.onPopState(e.state));
    window.addEventListener('hashchange', () => this.onHashChange());
    window.addEventListener('scroll', () => { this.scrollPositions.set(this.currentSeq, this.readScrollTop()); }, { passive: true });
  }

  private readScrollTop(): number {
    return window.scrollY || document.documentElement.scrollTop || (document.body ? document.body.scrollTop : 0) || 0;
  }

  private restoreScroll(seq: number) {
    const y = this.scrollPositions.get(seq) ?? 0;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        try { window.scrollTo({ top: y, behavior: 'instant' as ScrollBehavior }); } catch { window.scrollTo(0, y); }
      });
    });
  }

  private syncTrailToSeq(seq: number, rootFlag: boolean) {
    let idx = this.navTrail.findIndex(e => e.seq === seq);
    if (idx < 0) {
      this.navTrail.push({ seq, view: this.view, params: { ...this.viewParams }, root: rootFlag });
      idx = this.navTrail.length - 1;
    }
    this.navTrailIndex = idx;
  }

  private onPopState(st: any) {
    this.backInFlight = false;
    if (this.backLockTimer) { clearTimeout(this.backLockTimer); this.backLockTimer = null; }
    // 若本次 history traversal 还伴随 hashchange，标记由紧随其后的 hashchange 消费并跳过，防止连退两页
    this.skipNextHashFor = location.hash;

    if (st && st.mwRoute === 1 && typeof st.seq === 'number') {
      const nextView = ((VIEWS as any[]).some(v => v.id === st.view) ? st.view : this.view) as ViewId;
      if (this.state?.settings?.pure && !PURE_VIEWS.includes(nextView)) return;
      this.view = nextView;
      this.viewParams = st.params ? { ...st.params } : {};
      this.currentSeq = st.seq;
      this.mobileNavOpen = false;
      this.syncTrailToSeq(st.seq, !!st.root);
      this.emit();
      this.restoreScroll(st.seq);
      return;
    }
    // 外部脚本直接修改 location.hash 产生的新历史条目（history.state 为 null）
    this.onExternalHashEntry();
  }

  private onHashChange() {
    if (this.skipNextHashFor !== null) {
      const skip = this.skipNextHashFor;
      this.skipNextHashFor = null;
      if (skip === location.hash) return;
    }
    this.onExternalHashEntry();
  }

  private onExternalHashEntry() {
    const h = parseViewHash(location.hash, VIEWS.map(v => v.id));
    let nextView: ViewId = this.state?.settings?.pure ? 'kb' : 'study';
    let nextParams: Record<string, any> = {};
    if (h) {
      const r = resolveRoute(h);
      nextView = (r.legacy ? r.view : h) as ViewId;
      nextParams = r.legacy ? { legacyView: r.legacy } : {};
    }
    if (this.state?.settings?.pure && !PURE_VIEWS.includes(nextView)) return;
    this.view = nextView;
    this.viewParams = nextParams;
    const seq = ++this.routeSeq;
    this.currentSeq = seq;
    this.mobileNavOpen = false;
    try {
      history.replaceState({ mwRoute: 1, seq, view: nextView, params: nextParams, navDepth: this.navTrailIndex + 1, root: false }, '', location.href);
    } catch { /* ignore */ }
    this.navTrail = this.navTrail.slice(0, this.navTrailIndex + 1);
    this.navTrail.push({ seq, view: nextView, params: { ...nextParams }, root: false });
    if (this.navTrail.length > 60) this.navTrail.shift();
    this.navTrailIndex = this.navTrail.length - 1;
    this.emit();
  }

  /** 统一返回核心：弹窗/介绍/抽屉优先，其次按浏览器历史回退，最后回主界面（原生壳与网页 goBack 共用） */
  private backCore(): boolean {
    if (this.modal) { this.closeModal(); return true; }
    if (this.introOpen) { this.closeIntro(); return true; }
    if (this.mobileNavOpen) { this.mobileNavOpen = false; this.emit(); return true; }
    if (this.backInFlight) return true;

    const cur = this.navTrail[this.navTrailIndex];
    if (cur && !cur.root) {
      this.scrollPositions.set(this.currentSeq, this.readScrollTop());
      this.backInFlight = true;
      this.backLockTimer = setTimeout(() => { this.backInFlight = false; }, 800);
      history.back();
      return true;
    }

    const home: ViewId = this.state?.settings?.pure ? 'kb' : 'study';
    if (this.view !== home) {
      this.navTrail = [{ seq: this.currentSeq, view: home, params: {}, root: true }];
      this.navTrailIndex = 0;
      this.applyRoute(home, {}, false, true);
      return true;
    }
    return false;
  }

  private setupBackBridge() {
    window.__v4Back = () => this.backCore();
  }

  private applyRoute(view: ViewId, params: Record<string, any>, pushHash: boolean, replaceHash = false) {
    const nextParams = params || {};
    this.view = view; this.viewParams = nextParams; this.mobileNavOpen = false;
    if (pushHash) {
      this.scrollPositions.set(this.currentSeq, this.readScrollTop());
      this.navTrail = this.navTrail.slice(0, this.navTrailIndex + 1);
      const seq = ++this.routeSeq;
      const target = buildViewHash(view);
      try {
        history.pushState({ mwRoute: 1, seq, view, params: nextParams, navDepth: this.navTrail.length, root: false }, '', target);
      } catch { try { location.hash = target; } catch { /* ignore */ } }
      this.currentSeq = seq;
      this.navTrail.push({ seq, view, params: { ...nextParams }, root: false });
      if (this.navTrail.length > 60) this.navTrail.shift();
      this.navTrailIndex = this.navTrail.length - 1;
      this.emit();
      try { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); } catch { window.scrollTo(0, 0); }
      return;
    }
    if (replaceHash) {
      const target = buildViewHash(view);
      const curRoot = this.navTrail[this.navTrailIndex]?.root ?? true;
      try { history.replaceState({ mwRoute: 1, seq: this.currentSeq, view, params: nextParams, navDepth: this.navTrailIndex, root: curRoot }, '', target); } catch { /* ignore */ }
      if (this.navTrail[this.navTrailIndex]) this.navTrail[this.navTrailIndex] = { ...this.navTrail[this.navTrailIndex], view, params: { ...nextParams } };
      this.emit();
      try { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); } catch { window.scrollTo(0, 0); }
      return;
    }
    this.emit();
  }

  navigate(view: ViewId | string, params: Record<string, any> = {}) {
    if (!(VIEWS as any[]).some(v => v.id === view)) {
      const r = resolveRoute(String(view));
      view = r.view as ViewId;
      params = { ...params };
    }
    if (this.state.settings.pure && !PURE_VIEWS.includes(view as string)) {
      this.toast('纯净专注模式已开启，仅开放知识库与题库练习', 'info');
      view = 'kb'; params = {};
    }
    // 重复点击当前所在入口不再压历史（App 习惯：回到顶部）
    if (view === this.view && JSON.stringify(params) === JSON.stringify(this.viewParams)) {
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch { window.scrollTo(0, 0); }
      return;
    }
    this.applyRoute(view as ViewId, params, true);
  }

  goBack() {
    if (window.__v4Back && window.__v4Back()) return;
  }

  applySettings() {
    const s = this.state.settings;
    const dark = s.theme === 'dark' || (s.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.palette = s.palette || 'sky';
    document.documentElement.style.setProperty('--font-scale', String(s.fontScale || 1));
  }

  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(async () => {
      this.storageOk = await persistSnapshot(this.state);
      this.emit();
    }, 220);
  }

  async refresh() {
    this.state = await this.core.call<AppState>('getState');
    this.stats = await this.core.call<StatsResult>('stats');
    this.applySettings();
    this.scheduleSave();
    this.emit();
  }

  async act<T = any>(method: string, params: Record<string, unknown> = {}, silent = false): Promise<T | null> {
    try {
      const res = await this.core.call<T>(method, params);
      await this.refresh();
      return res;
    } catch (e: any) {
      if (!silent) this.toast(e?.message || '内核操作失败', 'err');
      throw e;
    }
  }

  async setSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    await this.act('setSetting', { key, value });
    if (key === 'pure' && value === true && !PURE_VIEWS.includes(this.view)) this.navigate('kb');
  }

  toast(text: string, kind: ToastSpec['kind'] = 'ok') {
    const id = Date.now() + Math.random();
    this.toasts.push({ id, text, kind });
    this.toasts = this.toasts.slice(-3);
    this.emit();
    setTimeout(() => { this.toasts = this.toasts.filter(t => t.id !== id); this.emit(); }, 2800);
  }

  openModal(spec: ModalSpec) { this.modal = spec; this.emit(); }
  closeModal() { const cb = this.modal?.onClose; this.modal = null; this.emit(); cb?.(); }

  confirm(title: string, message: string, onConfirm: () => void | Promise<void>, danger = false) {
    this.openModal({
      title,
      render: (close) => (
        <div>
          <p style="line-height:1.8;color:var(--tx-2);margin-bottom:18px">{message}</p>
          <div style="display:flex;gap:10px;justify-content:flex-end">
            <button class="btn" onClick={close}>取消</button>
            <button class={danger ? 'btn danger' : 'btn primary'} onClick={async () => { close(); await onConfirm(); }}>确认</button>
          </div>
        </div>
      )
    });
  }

  closeIntro() {
    this.introOpen = false; this.emit();
    this.setSetting('introSeen', true).catch(() => {});
  }

  openIntro() { this.introOpen = true; this.emit(); }

  // ---- E时代通行证 OIDC 登录（可选；后端未部署时静默降级，不影响本地功能） ----
  async refreshOidc() {
    try {
      const r = await fetch(API_ENDPOINTS.me, { credentials: 'include', headers: { Accept: 'application/json' } });
      if (r.status === 401) {
        this.oidcStatus = 'anonymous'; this.oidcUser = null; this.oidcError = '';
      } else if (r.ok) {
        const d = await r.json();
        if (d?.authenticated && d?.user) { this.oidcStatus = 'authenticated'; this.oidcUser = d.user; this.oidcError = ''; }
        else { this.oidcStatus = 'anonymous'; this.oidcUser = null; }
      } else {
        this.oidcStatus = 'unavailable'; this.oidcUser = null; this.oidcError = `HTTP ${r.status}`;
      }
    } catch (e: any) {
      this.oidcStatus = 'unavailable'; this.oidcUser = null; this.oidcError = String(e?.message || e);
    }
    await this.refreshCloud();
    // 登录后自动把本地暂存的学习事件补传到云端
    if (this.oidcStatus === 'authenticated') flushOutboxWithBackoff().catch(() => {});
    this.emit();
  }

  async refreshCloud() {
    try {
      const c = await probeCloud();
      this.cloudSupported = c.supported;
      this.cloudLoggedIn = c.loggedIn;
      this.cloudLatestRev = c.latestRevision;
    } catch {
      this.cloudSupported = false; this.cloudLoggedIn = false;
    }
  }

  async cloudBackup() {
    if (this.cloudBusy) return;
    this.cloudBusy = true; this.emit();
    try {
      const rev = await apiCloudBackup(() => this.core.call('exportBackup'), this.bundles.core.version);
      this.cloudLatestRev = rev; this.cloudLoggedIn = true;
      this.toast(`已备份到云端（第 ${rev} 版）`);
    } catch (e: any) {
      this.toast('云端备份失败：' + String(e?.message || e), 'err');
    } finally {
      this.cloudBusy = false; this.emit();
    }
  }

  async cloudRestore() {
    if (this.cloudBusy) return;
    this.cloudBusy = true; this.emit();
    try {
      const r = await apiCloudRestore();
      await this.act('importBackup', { data: r.data, mode: 'merge' });
      this.toast(`已从云端合并恢复（第 ${r.revision} 版备份）`);
      await this.refreshCloud();
    } catch (e: any) {
      this.toast('从云端恢复失败：' + String(e?.message || e), 'err');
    } finally {
      this.cloudBusy = false; this.emit();
    }
  }

  startOidcLogin() {
    location.href = API_ENDPOINTS.login;
  }

  async oidcLogout() {
    try { await fetch(API_ENDPOINTS.logout, { method: 'POST', credentials: 'include' }); } catch {}
    this.oidcStatus = 'anonymous'; this.oidcUser = null; this.cloudLoggedIn = false; this.emit();
    this.toast('已退出 E时代通行证 登录');
  }

  /** 手动触发本地事件上传（未登录时静默跳过并提示本地已保存） */
  async syncProgressNow(showToast = true) {
    const r = await flushOutboxWithBackoff();
    if (showToast) {
      if (r.skipped) this.toast('未登录：学习记录已保存在本机，登录后会自动同步', 'info');
      else if (r.error && r.uploaded === 0) this.toast('同步暂时失败，记录已保存在本机', 'info');
      else this.toast(r.uploaded ? `已上传 ${r.uploaded} 条学习记录` : '学习记录已是最新');
    }
    return r;
  }

  async exportData() {
    try {
      const data = await this.core.call('exportBackup');
      const name = `数学工作台备份_${new Date().toISOString().slice(0, 10)}.json`;
      downloadJson(name, data);
      this.toast('备份文件已导出（包含 v4 快照与 v2 兼容键）');
      return data;
    } catch (e: any) { this.toast('导出失败：' + e.message, 'err'); return null; }
  }

  async importData(data: unknown, mode: 'replace' | 'merge') {
    await this.act('importBackup', { data, mode });
    this.toast(mode === 'merge' ? '备份已合并导入' : '备份已恢复');
  }

  private setupServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (__SINGLE_FILE__ || location.protocol === 'file:' || location.hostname === 'appassets.androidplatform.net' || window.MathCoreAndroid) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.register('./sw.js').then(reg => {
      this.swRegistration = reg;
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && (hadController || navigator.serviceWorker.controller)) {
            this.updateReady = true; this.emit();
          }
        });
      });
    }).catch(e => console.warn('SW 注册跳过:', e));
  }

  applySwUpdate() {
    const w = this.swRegistration?.waiting;
    if (!w) { location.reload(); return; }
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    w.postMessage({ type: 'SKIP_WAITING' });
  }

  getMigrationReport() { return readMigrationReport(); }
}

export const store = new AppStore();

export function useStore() {
  const [, setTick] = useState(0);
  useEffect(() => store.subscribe(() => setTick(x => x + 1)), []);
  return store;
}

export function useMediaQuery(query: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setM(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [query]);
  return m;
}
