import type { AppState } from '../types';
import type { CoreClient } from './client';

const DB_NAME = 'math-workbench-v4';
const STORE = 'kv';
const SNAPSHOT_KEY = 'state_v4';
const LS_BACKUP = 'v4_state_backup';
const LS_REPORT = 'v4_migration_report';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB 打开失败'));
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch { return null; }
}

export async function idbPut(key: string, value: unknown): Promise<boolean> {
  try {
    const db = await openDb();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    });
  } catch { return false; }
}

export const LEGACY_KEYS = [
  'v2_mastered', 'v2_records', 'v2_wrong', 'v2_fav', 'v2_studyDone', 'v2_checkins',
  'v2_wronghits', 'v2_mockhist', 'v2_notes', 'v2_reasons', 'v2_fc', 'v2_examdate',
  'v2_theme', 'v2_pure', 'v2_chapter', 'v2_formulaOn', 'v2_maps_mode', 'v2_sidebarCollapsed',
  'v2_mocksave', 'v2_flyOn', 'v2_flyOff'
];

function readLegacyRaw(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (const k of LEGACY_KEYS) {
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = v;
    }
  } catch { /* 隐私模式下 localStorage 可能拒绝访问 */ }
  return out;
}

export interface LoadOutcome {
  source: 'idb' | 'local-backup' | 'legacy' | 'fresh';
  report: any | null;
}

export async function loadInitialState(core: CoreClient): Promise<LoadOutcome> {
  const fromIdb = await idbGet<AppState>(SNAPSHOT_KEY);
  if (fromIdb && fromIdb.schemaVersion === 4) {
    await core.call('importBackup', { data: fromIdb, mode: 'replace' });
    return { source: 'idb', report: null };
  }
  try {
    const raw = localStorage.getItem(LS_BACKUP);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.schemaVersion === 4) {
        await core.call('importBackup', { data: parsed, mode: 'replace' });
        return { source: 'local-backup', report: null };
      }
    }
  } catch { /* 忽略损坏的本地镜像，继续尝试旧数据 */ }

  const legacy = readLegacyRaw();
  if (Object.keys(legacy).length > 0) {
    try {
      const rep = await core.call<any>('migrateLegacy', { legacy, replace: true });
      try { localStorage.setItem(LS_REPORT, JSON.stringify({ ...rep, state: undefined, time: Date.now() })); } catch {}
      return { source: 'legacy', report: rep };
    } catch (e) {
      console.warn('旧数据迁移失败，以全新状态启动', e);
    }
  }
  try {
    const prevReport = localStorage.getItem(LS_REPORT);
    return { source: 'fresh', report: prevReport ? JSON.parse(prevReport) : null };
  } catch { return { source: 'fresh', report: null }; }
}

export function readMigrationReport(): any | null {
  try { const s = localStorage.getItem(LS_REPORT); return s ? JSON.parse(s) : null; } catch { return null; }
}

function mirrorLegacy(state: AppState) {
  try {
    const set = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));
    set('v2_mastered', Object.keys(state.mastered).filter(k => state.mastered[k]));
    set('v2_records', state.records);
    set('v2_wrong', state.wrong);
    set('v2_fav', state.fav);
    set('v2_studyDone', state.studyDone);
    set('v2_checkins', state.checkins);
    set('v2_wronghits', state.wronghits);
    set('v2_mockhist', state.mockhist);
    set('v2_notes', state.notes);
    set('v2_reasons', state.reasons);
    set('v2_fc', state.fc);
    set('v2_examdate', state.settings.examDate);
    set('v2_theme', state.settings.theme);
    set('v2_pure', state.settings.pure);
    set('v2_chapter', state.settings.chapter);
    set('v2_formulaOn', state.settings.formulaOn);
    set('v2_maps_mode', state.settings.mapsMode);
    set('v2_sidebarCollapsed', state.settings.sidebarCollapsed);
    if (state.mocksave) set('v2_mocksave', state.mocksave); else localStorage.removeItem('v2_mocksave');
  } catch { /* 配额不足不影响 IDB 主存储 */ }
}

export async function persistSnapshot(state: AppState): Promise<boolean> {
  const ok = await idbPut(SNAPSHOT_KEY, state);
  try {
    localStorage.setItem(LS_BACKUP, JSON.stringify(state));
    mirrorLegacy(state);
    return ok;
  } catch { return ok; }
}

export function persistSyncFallback(state: AppState) {
  try {
    localStorage.setItem(LS_BACKUP, JSON.stringify(state));
    mirrorLegacy(state);
  } catch {}
}
