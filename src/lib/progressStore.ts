/**
 * V5 本地学习行为事件表（IndexedDB 独立库 mw_progress，避免改动旧库版本）。
 * 记录：作答（含耗时/提示层级）、提示请求、学习时长心跳；均进入 outbox 待同步。
 * 未登录或离线时全部先落本地，登录后由 progressSync 补传。
 */

const DB_NAME = 'mw_progress';
const DB_VERSION = 1;
const STORES = ['attempts', 'outbox', 'dailyStats'] as const;

export interface AttemptEvent {
  clientEventId: string;
  questionId: string;
  kp: string;
  kpIds?: string[];
  subject: string;
  mode: string;
  isCorrect: boolean;
  elapsedMs: number | null;
  hintLevel: number;
  occurredAt: string;
  synced: boolean;
  migrated?: boolean;
}
export interface HintEvent {
  clientEventId: string;
  questionId: string;
  level: number;
  elapsedMs: number;
  occurredAt: string;
}
export interface OutboxItem {
  seq?: number;
  kind: 'attempt' | 'hint' | 'activity';
  payload: any;
  createdAt: string;
  retries: number;
}
export interface DailyStat { day: string; seconds: number; attempts: number; correct: number; hints: number; }

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('attempts')) {
          const s = db.createObjectStore('attempts', { keyPath: 'clientEventId' });
          s.createIndex('byAt', 'occurredAt');
          s.createIndex('byQid', 'questionId');
        }
        if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
        if (!db.objectStoreNames.contains('dailyStats')) db.createObjectStore('dailyStats', { keyPath: 'day' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void, fallback: T): Promise<T> {
  return openDb().then(db => new Promise<T>((resolve) => {
    if (!db) { resolve(fallback); return; }
    try {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      const req = fn(s) as IDBRequest<T> | undefined;
      if (req) { req.onsuccess = () => resolve(req.result as T); req.onerror = () => resolve(fallback); }
      else { t.oncomplete = () => resolve(fallback); t.onerror = () => resolve(fallback); }
    } catch { resolve(fallback); }
  }));
}

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return (crypto as any).randomUUID();
  return 'evt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export function todayStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 记录一次作答（可由 submitAnswer 结果调用） */
export async function recordAttempt(ev: Omit<AttemptEvent, 'clientEventId' | 'synced' | 'occurredAt'> & { occurredAt?: string }): Promise<AttemptEvent> {
  const full: AttemptEvent = { ...ev, clientEventId: uuid(), synced: false, occurredAt: ev.occurredAt || new Date().toISOString() };
  await tx('attempts', 'readwrite', s => s.put(full), undefined as any);
  await tx('outbox', 'readwrite', s => s.add({ kind: 'attempt', payload: full, createdAt: full.occurredAt, retries: 0 }), undefined as any);
  const day = todayStr(new Date(full.occurredAt));
  const cur = (await tx<DailyStat | undefined>('dailyStats', 'readonly', s => s.get(day), undefined)) || { day, seconds: 0, attempts: 0, correct: 0, hints: 0 };
  cur.attempts += 1; if (full.isCorrect) cur.correct += 1;
  await tx('dailyStats', 'readwrite', s => s.put(cur), undefined as any);
  return full;
}

/** 记录一次提示请求（逐级） */
export async function recordHint(questionId: string, level: number, elapsedMs = 0): Promise<HintEvent> {
  const ev: HintEvent = { clientEventId: uuid(), questionId, level, elapsedMs, occurredAt: new Date().toISOString() };
  await tx('outbox', 'readwrite', s => s.add({ kind: 'hint', payload: ev, createdAt: ev.occurredAt, retries: 0 }), undefined as any);
  const day = todayStr();
  const cur = (await tx<DailyStat | undefined>('dailyStats', 'readonly', s => s.get(day), undefined)) || { day, seconds: 0, attempts: 0, correct: 0, hints: 0 };
  cur.hints += 1;
  await tx('dailyStats', 'readwrite', s => s.put(cur), undefined as any);
  return ev;
}

/** 学习时长心跳（每 30 秒一次，页面可见才计） */
export async function addStudySeconds(seconds: number): Promise<void> {
  if (seconds <= 0) return;
  const day = todayStr();
  const cur = (await tx<DailyStat | undefined>('dailyStats', 'readonly', s => s.get(day), undefined)) || { day, seconds: 0, attempts: 0, correct: 0, hints: 0 };
  cur.seconds += seconds;
  await tx('dailyStats', 'readwrite', s => s.put(cur), undefined as any);
  await tx('outbox', 'readwrite', s => s.add({ kind: 'activity', payload: { day, page: 'app', seconds, ts: new Date().toISOString() }, createdAt: new Date().toISOString(), retries: 0 }), undefined as any);
}

export async function getAllAttempts(): Promise<AttemptEvent[]> {
  return (await tx<AttemptEvent[]>('attempts', 'readonly', s => s.getAll(), [])) || [];
}
export async function getAllDaily(): Promise<DailyStat[]> {
  return (await tx<DailyStat[]>('dailyStats', 'readonly', s => s.getAll(), [])) || [];
}
export async function getOutbox(): Promise<OutboxItem[]> {
  return (await tx<OutboxItem[]>('outbox', 'readonly', s => s.getAll(), [])) || [];
}
export async function removeOutbox(seq: number): Promise<void> {
  await tx('outbox', 'readwrite', s => s.delete(seq), undefined as any);
}
export async function clearOutbox(): Promise<void> {
  await tx('outbox', 'readwrite', s => s.clear(), undefined as any);
}
export async function countOutbox(): Promise<number> {
  return (await tx<number>('outbox', 'readonly', s => s.count(), 0)) || 0;
}
