export const REASON_NAMES: Record<string, string> = {
  calc: '计算失误', concept: '概念不清', read: '审题错误', idea: '思路卡壳', care: '粗心看错', time: '时间不够'
};
export const DIFF_NAMES: Record<number, string> = { 1: '基础', 2: '中等', 3: '困难' };
export const LEVEL_NAMES = ['新卡', '见过', '熟悉', '熟练', '已掌握'];
export const SCOPE_LABELS: Record<string, string> = { both: '数一·数二通用', s1: '数一', s2: '数二' };
export const PURE_VIEWS = ['kb', 'bank'];

export function mediaUrl(src: string): string {
  if (!src) return '';
  if (src.startsWith('data:') || src.startsWith('http')) return src;
  const map = typeof window !== 'undefined' ? window.__MEDIA_INLINE__ : undefined;
  if (map && map[src]) return map[src];
  return src;
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}′${s % 60}″`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* 走兜底 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
}

export function openExternal(url: string) {
  if (window.MathCoreAndroid?.openExternal) { window.MathCoreAndroid.openExternal(url); return; }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function todayLocalStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function plainInlineText(nodes: { t: string; v?: string; tex?: string }[]): string {
  return (nodes || []).map(n => n.t === 'text' ? n.v : n.t === 'math' ? n.tex : ' ').join('');
}

/** V5 一级入口 → 该入口下的默认二级视图；用于把旧 view id 归一化 */
export const V5_HUB_DEFAULT: Record<string, string> = { learn: 'study', practice: 'bank', analysis: 'analysis', me: 'settings' };
/** 新视图 → 其所属一级入口下的默认页签视图（用于纯菜单展示时判断选中状态） */
export const V5_HUB_TABS: Record<string, string[]> = {
  learn: ['study', 'kb', 'formula', 'videos', 'resources', 'outline', 'maps', 'tree'],
  practice: ['bank', 'exam', 'mock', 'papers', 'flash'],
  analysis: ['analysis', 'weak', 'collection', 'favorites', 'recommend', 'review'],
  me: ['settings', 'about']
};
export function v5HubOf(view: string): string {
  for (const [h, list] of Object.entries(V5_HUB_TABS)) if (list.includes(view)) return h;
  return 'learn';
}
