/**
 * V5 路由懒加载包装：首屏只加载当前视图，切换时按需拉取对应 chunk。
 * 用 Preact 的 h + Component 实现最小 Suspense，避免引入 preact/compat。
 */
import { h, Component, type ComponentChildren } from 'preact';
import type { ViewId } from '../store';

export interface LazyViewMeta { loader: () => Promise<Record<string, any>>; name: string }

function makeLazy(meta: LazyViewMeta) {
  let Loaded: any = null;
  let pending: Promise<any> | null = null;
  let failed = false;
  async function ensure() {
    if (Loaded) return Loaded;
    if (!pending) {
      pending = meta.loader().then(mod => { Loaded = mod[meta.name]; return Loaded; }).catch(err => { failed = true; throw err; });
    }
    return pending;
  }
  class LazyBoundary extends Component<{ viewKey: string }, { state: 'loading' | 'ready' | 'error' }> {
    state = { state: Loaded ? 'ready' : 'loading' } as { state: 'loading' | 'ready' | 'error' };
    private mounted = false;
    componentDidMount() {
      this.mounted = true;
      if (!Loaded) this.load();
    }
    componentWillUnmount() { this.mounted = false; }
    async load() {
      try {
        await ensure();
        if (this.mounted) this.setState({ state: 'ready' });
      } catch {
        if (this.mounted) this.setState({ state: 'error' });
      }
    }
    render(): ComponentChildren {
      const st = this.state.state;
      if (st === 'error' || failed) {
        return (
          <div class="card" style="padding:24px;text-align:center">
            <p style="margin:0 0 10px">这一页没加载出来，可能是网络不稳定。</p>
            <button class="btn primary sm" onClick={() => { failed = false; this.setState({ state: 'loading' }); this.load(); }}>重试</button>
          </div>
        );
      }
      if (Loaded) { const C = Loaded; return <C key={this.props.viewKey} />; }
      return (
        <div class="v5-skeleton" aria-busy="true" aria-label="页面加载中">
          <div class="sk-line" /><div class="sk-line short" /><div class="sk-block" /><div class="sk-block tall" />
        </div>
      );
    }
  }
  return function LazyView(path: { viewKey: string }) {
    return <LazyBoundary viewKey={path.viewKey} />;
  };
}

const REGISTRY: Partial<Record<ViewId, LazyViewMeta>> = {
  study: { loader: () => import('../views/StudyViews'), name: 'StudyView' },
  outline: { loader: () => import('../views/StudyViews'), name: 'OutlineView' },
  kb: { loader: () => import('../views/StudyViews'), name: 'KbView' },
  formula: { loader: () => import('../views/StudyViews'), name: 'FormulaView' },
  videos: { loader: () => import('../views/V5Views'), name: 'VideoView' },
  bank: { loader: () => import('../views/PracticeViews'), name: 'BankView' },
  exam: { loader: () => import('../views/PracticeViews'), name: 'ExamView' },
  mock: { loader: () => import('../views/PracticeViews'), name: 'MockView' },
  papers: { loader: () => import('../views/PracticeViews'), name: 'PapersView' },
  flash: { loader: () => import('../views/MemoryViews'), name: 'FlashView' },
  collection: { loader: () => import('../views/MemoryViews'), name: 'CollectionView' },
  maps: { loader: () => import('../views/MemoryViews'), name: 'MapsView' },
  tree: { loader: () => import('../views/MemoryViews'), name: 'TreeView' },
  resources: { loader: () => import('../views/ResourceView'), name: 'ResourceView' },
  about: { loader: () => import('../views/SystemViews'), name: 'AboutView' },
  settings: { loader: () => import('../views/SystemViews'), name: 'SettingsView' },
  analysis: { loader: () => import('../views/V5Views'), name: 'AnalysisView' },
  weak: { loader: () => import('../views/V5Views'), name: 'WeakView' },
  favorites: { loader: () => import('../views/V5Views'), name: 'FavoritesView' },
  recommend: { loader: () => import('../views/V5Views'), name: 'RecommendView' },
  review: { loader: () => import('../views/V5Views'), name: 'ReviewView' }
};

/** 预取相邻视图（空闲时调用，避免切换时等待） */
export function prewarmView(view: ViewId) {
  const meta = REGISTRY[view];
  if (!meta) return;
  const idle = (window as any).requestIdleCallback || ((fn: any) => setTimeout(fn, 600));
  idle(() => { meta.loader().catch(() => {}); });
}

export function lazyView(view: ViewId) {
  const meta = REGISTRY[view];
  if (!meta) return null;
  return makeLazy(meta);
}

export const LAZY_VIEWS: Partial<Record<ViewId, () => any>> = Object.fromEntries(
  (Object.keys(REGISTRY) as ViewId[]).map(v => [v, lazyView(v)])
) as Partial<Record<ViewId, () => any>>;

// 供测试/预取使用
export function viewChunkNames() { return Object.keys(REGISTRY); }