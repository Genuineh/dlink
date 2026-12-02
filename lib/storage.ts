import type { MachineProfile, Settings } from './model.ts';
import { DEFAULT_SETTINGS, machinesFromProfiles, sanitizeMachines, sanitizeProfiles, sanitizeSettings } from './model.ts';

const MACHINES_KEY = 'dlink.machines.v1';
const SETTINGS_KEY = 'dlink.settings.v1';
const LEGACY_PROFILES_KEY = 'dlink.profiles.v1';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readJson(key: string): unknown {
  try {
    const raw = storage()?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function loadMachines(): MachineProfile[] {
  const stored = readJson(MACHINES_KEY);
  if (stored) return sanitizeMachines(stored);
  const legacy = readJson(LEGACY_PROFILES_KEY);
  if (!Array.isArray(legacy)) return [];
  return machinesFromProfiles(sanitizeProfiles(legacy));
}

export function saveMachines(machines: MachineProfile[]): void {
  try {
    storage()?.setItem(MACHINES_KEY, JSON.stringify(machines.slice(0, 16)));
  } catch {
    // Storage can be denied; the in-memory session still works.
  }
}

export function loadSettings(): Settings {
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    return raw ? sanitizeSettings(JSON.parse(raw)) : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be denied; the in-memory session still works.
  }
}

export function clearMachines(): void {
  try {
    storage()?.removeItem(MACHINES_KEY);
    storage()?.removeItem(LEGACY_PROFILES_KEY);
  } catch {
    // ignore
  }
}
