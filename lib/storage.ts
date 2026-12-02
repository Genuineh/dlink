import type { Settings, ScreenProfile } from './model.ts';
import { sanitizeProfiles, sanitizeSettings, DEFAULT_SETTINGS } from './model.ts';

const PROFILES_KEY = 'dlink.profiles.v1';
const SETTINGS_KEY = 'dlink.settings.v1';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadProfiles(): ScreenProfile[] {
  try {
    const raw = storage()?.getItem(PROFILES_KEY);
    return raw ? sanitizeProfiles(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveProfiles(profiles: ScreenProfile[]): void {
  try {
    storage()?.setItem(PROFILES_KEY, JSON.stringify(profiles.slice(0, 16)));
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

export function clearProfiles(): void {
  try {
    storage()?.removeItem(PROFILES_KEY);
  } catch {
    // ignore
  }
}
