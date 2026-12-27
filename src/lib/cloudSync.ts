// 云端学习数据备份客户端（对接 server-django 的 /api/sync/*）
// 纯静态托管（GitHub Pages）或旧 Node 后端没有 /api/sync 时：probeCloud 返回 supported:false，界面不显示云同步按钮。
import { OIDC_API_BASE } from './oidc';
import { buildEnvelope, unwrapEnvelope } from '../core/vanilla/backup-envelope.mjs';

export interface CloudStatus {
  supported: boolean;
  loggedIn: boolean;
  latestRevision: number | null;
}

export async function probeCloud(): Promise<CloudStatus> {
  try {
    const r = await fetch(`${OIDC_API_BASE}/api/sync/status`, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (r.status !== 200 && r.status !== 401) return { supported: false, loggedIn: false, latestRevision: null };
    const d = await r.json().catch(() => null);
    if (!d || (d.backend !== 'django' && d.backend !== 'retinbox')) return { supported: false, loggedIn: false, latestRevision: null };
    if (r.status === 401 || !d.loggedIn) return { supported: true, loggedIn: false, latestRevision: null };
    return { supported: true, loggedIn: true, latestRevision: typeof d.latestRevision === 'number' ? d.latestRevision : null };
  } catch {
    return { supported: false, loggedIn: false, latestRevision: null };
  }
}

async function csrfTokenFromMe(): Promise<string> {
  const r = await fetch(`${OIDC_API_BASE}/auth/me`, { credentials: 'include', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`登录状态已失效（HTTP ${r.status}）`);
  const d = await r.json();
  if (!d?.csrfToken) throw new Error('后端未返回 csrfToken');
  return String(d.csrfToken);
}

export async function backupToCloud(getBackup: () => Promise<Record<string, unknown>>, appVersion = '4.2.0'): Promise<number> {
  const token = await csrfTokenFromMe();
  const raw = await getBackup();
  const body = buildEnvelope(raw, appVersion);
  const r = await fetch(`${OIDC_API_BASE}/api/sync/state`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.error ? String(d.error) : `HTTP ${r.status}`);
  return Number(d.revision || 0);
}

export async function restoreFromCloud(): Promise<{ data: Record<string, unknown>; revision: number }> {
  const r = await fetch(`${OIDC_API_BASE}/api/sync/state`, { credentials: 'include', headers: { Accept: 'application/json' } });
  const d = await r.json().catch(() => null);
  if (r.status === 404) throw new Error('云端还没有备份，先点「云端备份」');
  if (!r.ok) throw new Error(d?.error ? String(d.error) : `HTTP ${r.status}`);
  const data = unwrapEnvelope(d?.data);
  return { data, revision: Number(d.revision || 0) };
}
