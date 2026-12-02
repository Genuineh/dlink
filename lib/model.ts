import { normalizeFingerprint, splitEndpoint } from './endpoint.ts';
import { layoutFor, type GridPreference } from './layout.ts';
import type { ModKey } from './keys.ts';

export interface ScreenProfile {
  id: string;
  name: string;
  url: string;
  fingerprint: string;
  gatewayName: string;
  vncUsername?: string;
  createdAt: number;
}

export type QualityPreset = 'sharp' | 'balanced' | 'fast' | 'low';

export interface Settings {
  modKey: ModKey;
  quality: QualityPreset;
  scaleMode: 'fit' | 'actual';
  grid: GridPreference;
  haptics: boolean;
  stickyModifiers: boolean;
  keyboardAutoShow: boolean;
  broadcastInput: boolean;
  dotCursor: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  modKey: 'super',
  quality: 'sharp',
  scaleMode: 'fit',
  grid: 'auto',
  haptics: true,
  stickyModifiers: true,
  keyboardAutoShow: false,
  broadcastInput: false,
  dotCursor: true,
};

export const QUALITY_PRESETS: Record<QualityPreset, { label: string; qualityLevel: number; compressionLevel: number }> = {
  sharp: { label: '清晰优先', qualityLevel: 8, compressionLevel: 1 },
  balanced: { label: '均衡', qualityLevel: 6, compressionLevel: 3 },
  fast: { label: '流畅优先', qualityLevel: 3, compressionLevel: 6 },
  low: { label: '低带宽', qualityLevel: 1, compressionLevel: 8 },
};

const MOD_KEYS: ModKey[] = ['super', 'alt', 'ctrl'];
const QUALITIES: QualityPreset[] = ['sharp', 'balanced', 'fast', 'low'];
const GRIDS: GridPreference[] = ['auto', 'row', 'column', 'grid'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function sanitizeProfiles(value: unknown): ScreenProfile[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const seenEndpoints = new Set<string>();
  const profiles: ScreenProfile[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    try {
      const parts = splitEndpoint(String(item.url ?? ''));
      const fingerprint = normalizeFingerprint(String(item.fingerprint ?? ''));
      const endpointKey = `${parts.url}|${fingerprint}`;
      if (seenEndpoints.has(endpointKey)) continue;
      const rawId = typeof item.id === 'string' ? item.id.trim() : '';
      const id = rawId && !seenIds.has(rawId) ? rawId : `screen-${profiles.length + 1}-${fingerprint.slice(0, 8)}`;
      seenIds.add(id);
      seenEndpoints.add(endpointKey);
      const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 60) : parts.host;
      profiles.push({
        id,
        name,
        url: parts.url,
        fingerprint,
        gatewayName: typeof item.gatewayName === 'string' ? item.gatewayName.trim().slice(0, 48) : 'DLink',
        ...(typeof item.vncUsername === 'string' && item.vncUsername.trim()
          ? { vncUsername: item.vncUsername.trim().slice(0, 64) }
          : {}),
        createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0,
      });
    } catch {
      // Corrupt or insecure entries are dropped instead of being connected.
    }
    if (profiles.length >= 16) break;
  }
  return profiles;
}

export function sanitizeSettings(value: unknown): Settings {
  if (!isRecord(value)) return { ...DEFAULT_SETTINGS };
  const modKey = MOD_KEYS.includes(value.modKey as ModKey) ? (value.modKey as ModKey) : DEFAULT_SETTINGS.modKey;
  const quality = QUALITIES.includes(value.quality as QualityPreset)
    ? (value.quality as QualityPreset)
    : DEFAULT_SETTINGS.quality;
  const grid = GRIDS.includes(value.grid as GridPreference)
    ? (value.grid as GridPreference)
    : DEFAULT_SETTINGS.grid;
  const bool = (key: keyof Settings, fallback: boolean) =>
    typeof value[key] === 'boolean' ? (value[key] as boolean) : fallback;
  return {
    modKey,
    quality,
    scaleMode: value.scaleMode === 'actual' ? 'actual' : 'fit',
    grid,
    haptics: bool('haptics', DEFAULT_SETTINGS.haptics),
    stickyModifiers: bool('stickyModifiers', DEFAULT_SETTINGS.stickyModifiers),
    keyboardAutoShow: bool('keyboardAutoShow', DEFAULT_SETTINGS.keyboardAutoShow),
    broadcastInput: bool('broadcastInput', DEFAULT_SETTINGS.broadcastInput),
    dotCursor: bool('dotCursor', DEFAULT_SETTINGS.dotCursor),
  };
}

export function autoGrid(count: number, landscape: boolean): { cols: number; rows: number } {
  return layoutFor(count, 'auto', landscape);
}

export function mergeProfiles(current: ScreenProfile[], incoming: ScreenProfile[]): ScreenProfile[] {
  const byEndpoint = new Map(current.map((profile) => [`${profile.url}|${profile.fingerprint}`, profile]));
  for (const profile of incoming) {
    const key = `${profile.url}|${profile.fingerprint}`;
    const previous = byEndpoint.get(key);
    byEndpoint.set(key, previous ? { ...profile, id: previous.id, createdAt: previous.createdAt } : profile);
  }
  return [...byEndpoint.values()].slice(0, 16);
}
