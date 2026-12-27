export type V5Hub = 'learn' | 'practice' | 'analysis' | 'me';
export interface V5HubTab { id: string; label: string; view: string }

export const HUBS: V5Hub[];
export const HUB_DEFAULT: Record<V5Hub, string>;
export const LEGACY_ALIAS: Record<string, V5Hub | undefined>;
export const HUB_VIEWS: Record<V5Hub, string[]>;
export const HUB_TABS: Record<V5Hub, V5HubTab[]>;

export function isHub(id: string): id is V5Hub;
export function resolveRoute(id: string): { hub: V5Hub; view: string; legacy: string | null };
export function hubOfView(view: string): V5Hub;
export function tabOfView(view: string): string;
