export function parseViewHash<T extends string = string>(hash: string, validIds: readonly T[]): T | null;
export function buildViewHash(view: string): string;
