export const ENVELOPE_FORMAT: string;
export const ENVELOPE_VERSION: number;
export const DEFAULT_MAX_BYTES: number;
export function buildEnvelope<T extends Record<string, any>>(backupData: T, appVersion?: string): { format: string; envelopeVersion: number; appVersion: string; exportedAt: string; data: T };
export function unwrapEnvelope<T extends Record<string, any> = Record<string, any>>(payload: unknown, maxBytes?: number): T;
