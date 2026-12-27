// V5 学习事件同步客户端：把本地 outbox 里的作答/提示/时长事件批量上传到 /api/sync/events。
// 未登录或后端不可用时直接返回 {skipped:true}，前端保持本地暂存并提示。
import { API_ENDPOINTS } from './oidc';
import { getOutbox, removeOutbox, countOutbox, clearOutbox } from './progressStore';

declare const __OIDC_FILE_SUFFIX__: string | undefined;
const SUFFIX = typeof __OIDC_FILE_SUFFIX__ === 'string' ? __OIDC_FILE_SUFFIX__ : '';
const EVENTS_URL = `${''}/api/sync/events${SUFFIX}`;

export interface SyncResult { skipped: boolean; uploaded: number; remaining: number; error?: string }

async function csrf(): Promise<string | null> {
  try {
    const r = await fetch(API_ENDPOINTS.me, { credentials: 'include', headers: { Accept: 'application/json' } });
    if (!r.ok) return null;
    const d = await r.json();
    return d?.csrfToken || null;
  } catch { return null; }
}

export async function syncOutbox(): Promise<SyncResult> {
  const remaining0 = await countOutbox();
  if (remaining0 === 0) return { skipped: false, uploaded: 0, remaining: 0 };
  const token = await csrf();
  if (!token) return { skipped: true, uploaded: 0, remaining: remaining0, error: 'NOT_LOGGED_IN' };
  const items = (await getOutbox()).slice(0, 50);
  if (!items.length) return { skipped: false, uploaded: 0, remaining: remaining0 };
  let uploaded = 0;
  try {
    const r = await fetch(EVENTS_URL, {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token, Accept: 'application/json' },
      body: JSON.stringify({ items: items.map(it => ({ kind: it.kind, payload: it.payload })) })
    });
    if (!r.ok) return { skipped: false, uploaded: 0, remaining: remaining0, error: `HTTP ${r.status}` };
    const d = await r.json();
    const results = d?.data?.results || [];
    for (let i = 0; i < results.length; i++) {
      const res = results[i];
      const it = items[i];
      if (res && res.ok && it?.seq != null) { await removeOutbox(it.seq); uploaded++; }
    }
    const remaining = await countOutbox();
    return { skipped: false, uploaded, remaining };
  } catch (e: any) {
    return { skipped: false, uploaded, remaining: remaining0, error: String(e?.message || e) };
  }
}

/** 页面恢复可见/登录后调用：带退避的补传（单次，不阻塞 UI） */
export async function flushOutboxWithBackoff(tries = 0): Promise<SyncResult> {
  const res = await syncOutbox();
  if (res.remaining > 0 && !res.skipped && tries < 3) {
    await new Promise(r => setTimeout(r, 1500 * Math.pow(2, tries)));
    return flushOutboxWithBackoff(tries + 1);
  }
  return res;
}

export async function pullEvents(limit = 200): Promise<any> {
  const r = await fetch(`${EVENTS_URL}?limit=${limit}`, { credentials: 'include', headers: { Accept: 'application/json' } });
  if (!r.ok) return null;
  return r.json();
}

export { clearOutbox };
