/**
 * V5 路由纯函数（浏览器与 Node 均可直接 import）。
 * - resolveRoute：把旧 hash / 旧 view id 映射到 V5 一级入口
 * - HUB_DEFAULT / LEGACY_VIEW / HUB_TABS：展开一级入口 tab
 */

export const HUBS = ['learn', 'practice', 'analysis', 'me'];

export const HUB_DEFAULT = {
  learn: 'study',
  practice: 'bank',
  analysis: 'analysis',
  me: 'settings'
};

/** 旧视图 → 新一级入口（唯一真源） */
export const LEGACY_ALIAS = {
  study: 'learn', kb: 'learn', formula: 'learn', resources: 'learn', outline: 'learn', maps: 'learn', tree: 'learn', videos: 'learn',
  bank: 'practice', exam: 'practice', mock: 'practice', papers: 'practice', flash: 'practice',
  collection: 'analysis', analysis: 'analysis', weak: 'analysis', favorites: 'analysis', recommend: 'analysis', review: 'analysis',
  settings: 'me', about: 'me'
};

/** 一级入口下的二级视图（tab） */
export const HUB_VIEWS = {
  learn: ['study', 'kb', 'formula', 'videos', 'resources', 'outline', 'maps', 'tree'],
  practice: ['bank', 'exam', 'mock', 'papers', 'flash'],
  analysis: ['analysis', 'weak', 'collection', 'favorites', 'recommend', 'review'],
  me: ['settings', 'about']
};

export const HUB_TABS = {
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

export function isHub(id) {
  return HUBS.includes(id);
}

/** 旧 id（含新入口 id）→ { hub, view, legacy } */
export function resolveRoute(id) {
  if (isHub(id)) return { hub: id, view: HUB_DEFAULT[id], legacy: null };
  const hub = LEGACY_ALIAS[id];
  if (hub) return { hub, view: id, legacy: id };
  return { hub: 'learn', view: 'study', legacy: null };
}

/** 当前 view 属于哪个一级入口 */
export function hubOfView(view) {
  for (const h of HUBS) if (HUB_VIEWS[h].includes(view)) return h;
  return 'learn';
}

/** 当前一级入口下应该高亮的 tab */
export function tabOfView(view) {
  const hub = hubOfView(view);
  const tabs = HUB_TABS[hub] || [];
  const exact = tabs.find(t => t.view === view);
  if (exact) return exact.id;
  return tabs[0]?.id || 'course';
}
