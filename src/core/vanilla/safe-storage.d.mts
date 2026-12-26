export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export function readJson<T = unknown>(storage: StorageLike, key: string, fallback?: T): T;
export function writeJson(storage: StorageLike, key: string, val: unknown): boolean;
export function removeKey(storage: StorageLike, key: string): boolean;
