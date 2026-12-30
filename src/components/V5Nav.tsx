/**
 * V5 一级导航壳：学习 / 练习 / 分析 / 我的（4 个）。
 * 二级页签只做视图切换，所有旧视图仍可通过旧路由或镜像直达。
 */
import { useEffect, useState } from 'preact/hooks';
import { store, useStore } from '../store';
import { Icon } from './ui';
import { HUB_TABS, hubOfView, resolveRoute } from '../core/vanilla/v5-route.mjs';

const HUB_LABEL: Record<string, string> = { learn: '学习', practice: '练习', analysis: '分析', me: '我的' };
const HUB_ICON: Record<string, string> = { learn: 'book', practice: 'pen', analysis: 'chart', me: 'user' };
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
    if (hub === 'me') {
      if (s.view === 'about') return 'about';
      const st = s.viewParams?.settingsTab;
      return typeof st === 'string' && tabs.some(t => t.id === st && t.view === 'settings') ? st : 'account';
    }
    const exact = tabs.find(t => t.view === s.view);
    if (exact) return exact.id;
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
          onClick={() => hub === 'me' && t.view === 'settings' ? s.navigate('settings', { settingsTab: t.id }) : s.navigate(t.view)}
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
