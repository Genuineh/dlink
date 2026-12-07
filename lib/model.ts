import { hostForUrl, normalizeFingerprint, normalizeHost, splitEndpoint } from './endpoint.ts';
import { layoutFor, type GridPreference } from './layout.ts';
import { LOCAL_MOD_KEYS, type LocalModKey, type ModKey } from './keys.ts';
import { sanitizeCustomShortcuts, type CustomShortcut } from './shortcuts.ts';
import type { TextMode } from './textInput.ts';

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
  localMod: LocalModKey;
  customShortcuts: CustomShortcut[];
  inputMode: TextMode;
  inputTerminal: boolean;
  inputSendEnter: boolean;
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
  localMod: 'off',
  customShortcuts: [],
  inputMode: 'auto',
  inputTerminal: false,
  inputSendEnter: true,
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
  const localMod = LOCAL_MOD_KEYS.includes(value.localMod as LocalModKey)
    ? (value.localMod as LocalModKey)
    : DEFAULT_SETTINGS.localMod;
  const bool = (key: keyof Settings, fallback: boolean) =>
    typeof value[key] === 'boolean' ? (value[key] as boolean) : fallback;
  return {
    modKey,
    localMod,
    customShortcuts: sanitizeCustomShortcuts(value.customShortcuts),
    inputMode: value.inputMode === 'paste' || value.inputMode === 'type' ? value.inputMode : 'auto',
    inputTerminal: bool('inputTerminal', DEFAULT_SETTINGS.inputTerminal),
    inputSendEnter: bool('inputSendEnter', DEFAULT_SETTINGS.inputSendEnter),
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

export type MachineKind = 'login' | 'pairing';

export interface MachineScreenRef {
  name: string;
  /** Simple-connect route for login machines. */
  path?: string;
  /** Full wss:// endpoint for pairing machines. */
  url?: string;
  vncUsername?: string;
}

export interface MachineProfile {
  id: string;
  name: string;
  host: string;
  port: number;
  fingerprint: string;
  username: string;
  kind: MachineKind;
  screens: MachineScreenRef[];
  createdAt: number;
}

export interface RuntimeScreen {
  id: string;
  name: string;
  url: string;
  fingerprint: string;
  vncUsername?: string;
}

const TOKEN_PATH = /^\/[A-Za-z0-9_-]{8,128}$/;

function machineKey(machine: MachineProfile): string {
  return `${machine.host}:${machine.port}|${machine.kind}|${machine.username}|${machine.fingerprint}`;
}

export function machinesFromProfiles(profiles: ScreenProfile[]): MachineProfile[] {
  const groups = new Map<
    string,
    {
      name: string;
      host: string;
      port: number;
      fingerprint: string;
      screens: MachineScreenRef[];
      createdAt: number;
      id: string;
    }
  >();
  for (const profile of profiles) {
    try {
      const parts = splitEndpoint(profile.url);
      const key = `${parts.host}:${parts.port}|${profile.fingerprint}`;
      const existing = groups.get(key);
      const screen: MachineScreenRef = {
        name: profile.name,
        url: profile.url,
        ...(profile.vncUsername ? { vncUsername: profile.vncUsername } : {}),
      };
      if (existing) {
        if (!existing.screens.some((item) => item.url === screen.url)) existing.screens.push(screen);
        existing.createdAt = Math.min(existing.createdAt, profile.createdAt || Date.now());
      } else {
        groups.set(key, {
          id: `${profile.id}-machine`,
          name: profile.gatewayName || parts.host,
          host: parts.host,
          port: parts.port,
          fingerprint: profile.fingerprint,
          screens: [screen],
          createdAt: profile.createdAt || Date.now(),
        });
      }
    } catch {
      // ignore corrupt legacy entries
    }
  }
  return [...groups.values()].map((group) => ({
    ...group,
    username: '',
    kind: 'pairing' as const,
  }));
}

export function sanitizeMachines(value: unknown): MachineProfile[] {
  if (!Array.isArray(value)) return [];
  const machines: MachineProfile[] = [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  for (const item of value) {
    if (!isRecord(item)) continue;
    try {
      const host = normalizeHost(item.host);
      const port = Number(item.port);
      if (!Number.isInteger(port) || port < 1 || port > 65535) continue;
      const fingerprint = normalizeFingerprint(String(item.fingerprint ?? ''));
      const kind: MachineKind = item.kind === 'pairing' ? 'pairing' : 'login';
      const username = typeof item.username === 'string' && !/[\r\n:]/.test(item.username)
        ? item.username.trim().slice(0, 64)
        : kind === 'login' ? 'dlink' : '';
      if (!Array.isArray(item.screens) || item.screens.length === 0 || item.screens.length > 16) continue;
      const screens: MachineScreenRef[] = [];
      for (const rawScreen of item.screens) {
        if (!isRecord(rawScreen)) continue;
        const name = typeof rawScreen.name === 'string' && rawScreen.name.trim()
          ? rawScreen.name.trim().slice(0, 60)
          : `屏幕 ${screens.length + 1}`;
        if (kind === 'login') {
          const path = String(rawScreen.path ?? '');
          if (!TOKEN_PATH.test(path)) continue;
          screens.push({ name, path });
        } else {
          const parts = splitEndpoint(String(rawScreen.url ?? ''));
          screens.push({
            name,
            url: parts.url,
            ...(typeof rawScreen.vncUsername === 'string' && rawScreen.vncUsername.trim()
              ? { vncUsername: rawScreen.vncUsername.trim().slice(0, 64) }
              : {}),
          });
        }
      }
      if (!screens.length) continue;
      const rawId = typeof item.id === 'string' ? item.id.trim() : '';
      const id = rawId && !seenIds.has(rawId) ? rawId : `machine-${machines.length + 1}-${fingerprint.slice(0, 8)}`;
      const machine: MachineProfile = {
        id,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, 60) : host,
        host,
        port,
        fingerprint,
        username,
        kind,
        screens,
        createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0,
      };
      const key = machineKey(machine);
      if (seenIds.has(id) || seenKeys.has(key)) continue;
      seenIds.add(id);
      seenKeys.add(key);
      machines.push(machine);
    } catch {
      // Drop invalid machines rather than risking connecting somewhere unexpected.
    }
    if (machines.length >= 16) break;
  }
  return machines;
}

export function mergeMachines(current: MachineProfile[], incoming: MachineProfile[]): MachineProfile[] {
  const byKey = new Map(current.map((machine) => [machineKey(machine), machine]));
  for (const machine of incoming) {
    const key = machineKey(machine);
    const previous = byKey.get(key);
    byKey.set(key, previous
      ? { ...machine, id: previous.id, createdAt: previous.createdAt, name: machine.name || previous.name }
      : machine);
  }
  return [...byKey.values()].slice(0, 16);
}

/** Steps the active screen index and wraps around in both directions. */
export function stepScreenIndex(index: number, count: number, delta: number): number {
  if (count <= 0) return 0;
  const current = Math.trunc(index) % count;
  const next = (current + Math.trunc(delta)) % count;
  return next < 0 ? next + count : next;
}

export function runtimeScreens(machine: MachineProfile): RuntimeScreen[] {
  return machine.screens.flatMap((screen, index) => {
    try {
      const url = machine.kind === 'pairing'
        ? String(screen.url ?? '')
        : `wss://${hostForUrl(machine.host)}:${machine.port}${screen.path ?? ''}`;
      splitEndpoint(url);
      return [{
        id: `${machine.id}:${index}`,
        name: screen.name,
        url,
        fingerprint: machine.fingerprint,
        ...(screen.vncUsername ? { vncUsername: screen.vncUsername } : {}),
      }];
    } catch {
      return [];
    }
  });
}
