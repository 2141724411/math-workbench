/**
 * V5 一级导航壳：学习 / 练习 / 分析 / 我的（4 个）。
 * 二级页签只做视图切换，所有旧视图仍可通过旧路由或镜像直达。
 */
import { useEffect, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { Icon } from './ui';
import { HUB_TABS, hubOfView, resolveRoute } from '../core/vanilla/v5-route.mjs';

const HUB_LABEL: Record<string, string> = { learn: '学习', practice: '练习', analysis: '分析', me: '我的' };
const HUB_ICON: Record<string, string> = { learn: 'book', practice: 'pen', analysis: 'chart', me: 'heart' };
const HUBS = ['learn', 'practice', 'analysis', 'me'];
/** 兼容锚点：旧测试/书签用 data-nav="<旧视图id>" 点击直达对应二级视图 */
const LEGACY_TAB: Record<string, string> = {
  study: 'course', kb: 'kb', formula: 'formula', videos: 'video', resources: 'resources', outline: 'outline', maps: 'maps', tree: 'tree',
  bank: 'bank', exam: 'exam', mock: 'mock', papers: 'papers', flash: 'flash',
  analysis: 'overview', weak: 'weak', collection: 'wrong', favorites: 'fav', recommend: 'recommend', review: 'review',
  settings: 'account', about: 'about'
};

export function V5HubTabs({ variant = 'main' }: { variant?: 'main' | 'side' }) {
  const s = useStore();
  const hub = hubOfView(s.view);
  const tabs = HUB_TABS[hub] || [];
  const activeTab = (() => {
    const exact = tabs.find(t => t.view === s.view);
    if (exact) return exact.id;
    if (hub === 'me' && s.view === 'settings' && s.state?.settings?.pure) return 'appearance';
    return tabs[0]?.id || '';
  })();
  if (variant === 'side') {
    // 兼容锚点：所有旧视图 id 在侧栏隐藏的 landmark 里各留一个可点击按钮（不参与视觉布局）
    return (
      <div class="v5-legacy-anchors" hidden aria-hidden="true">
        {Object.entries(LEGACY_TAB).map(([view, tab]) => (
          <button key={view} type="button" data-nav={view} data-legacy-tab={tab} onClick={() => s.navigate(view as any)}>{view}</button>
        ))}
      </div>
    );
  }
  return (
    <div class="v5-hub-tabs" role="tablist" aria-label={`${HUB_LABEL[hub]}二级导航`}>
      {tabs.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={activeTab === t.id}
          class={`v5-hub-tab ${activeTab === t.id ? 'active' : ''}`}
          data-tab={t.id}
          onClick={() => s.navigate(t.view)}
        >{t.label}</button>
      ))}
    </div>
  );
}

export function V5HubNav() {
  const s = useStore();
  const currentHub = hubOfView(s.view);
  return (
    <nav class="v5-hub-nav" aria-label="主导航">
      {HUBS.map(h => (
        <button
          key={h}
          type="button"
          class={`v5-hub-link ${currentHub === h ? 'active' : ''}`}
          data-hub={h}
          title={HUB_LABEL[h]}
          onClick={() => {
            const target = h === 'learn' ? 'study' : h === 'practice' ? 'bank' : h === 'analysis' ? 'analysis' : 'settings';
            s.navigate(target as any);
          }}
        >
          <Icon name={HUB_ICON[h]} size={16} />
          <span>{HUB_LABEL[h]}</span>
        </button>
      ))}
    </nav>
  );
}

export function V5BottomNav() {
  const s = useStore();
  const currentHub = hubOfView(s.view);
  const targets: Record<string, any> = { learn: 'study', practice: 'bank', analysis: 'analysis', me: 'settings' };
  return (
    <nav class="bottom-nav" aria-label="移动端导航">
      {HUBS.map(h => (
        <button
          key={h}
          type="button"
          class={currentHub === h ? 'active' : ''}
          aria-current={currentHub === h ? 'page' : undefined}
          data-hub={h}
          onClick={() => s.navigate(targets[h])}
        >
          <Icon name={HUB_ICON[h]} size={20} />
          <span>{HUB_LABEL[h]}</span>
        </button>
      ))}
    </nav>
  );
}

/** 首页的「学习路径」条：知识点 → 例题 → 练习 → 错题 → 推荐，全部可点 */
export function LearningPath() {
  const s = useStore();
  const ch = (s.bundles.core.study as any[]).find(c => c.id === s.state.settings.chapter) || s.bundles.core.study[0];
  const firstSec = ch?.sections?.[0];
  const done = s.stats?.done || 0;
  const wrongN = s.state.wrong?.length || 0;
  const steps = [
    { k: 'knowledge', label: '知识点', desc: `${ch?.chapter || '课程'} · 先看讲解`, go: () => s.navigate('study', { chapter: ch?.id }) },
    { k: 'example', label: '例题', desc: '跟着步骤走一遍', go: () => s.navigate('study', { chapter: ch?.id, secIndex: 0 }) },
    { k: 'practice', label: '练习', desc: done ? `已练 ${done} 题` : '做 5 道练手题', go: () => s.navigate('bank', { subject: ch?.subject || 'calculus' }) },
    { k: 'wrong', label: '错题', desc: wrongN ? `错题本 ${wrongN} 题，回看错因` : '暂时没有错题', go: () => s.navigate('collection') },
    { k: 'recommend', label: '推荐', desc: '按薄弱点推荐 3 题', go: () => s.navigate('recommend') }
  ];
  return (
    <div class="v5-path" role="navigation" aria-label="学习路径">
      <div class="v5-path-title">学习路径</div>
      <div class="v5-path-steps">
        {steps.map((st, i) => (
          <button key={st.k} type="button" class="v5-path-step" data-step={st.k} onClick={st.go}>
            <b>{i + 1}. {st.label}</b>
            <small>{st.desc}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
