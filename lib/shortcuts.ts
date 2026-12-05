import { KEYS, shortcutLabel } from './keys.ts';

export interface CustomShortcut {
  id: string;
  label: string;
  /** Key ids from `KEYS`, or `Mod` for the configured niri Mod key. */
  keys: string[];
}

export const MAX_CUSTOM_SHORTCUTS = 32;
const MAX_KEYS = 6;
const MAX_LABEL = 40;
const MODIFIER_IDS = new Set(['Mod', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltLeft']);

/** Physical `KeyboardEvent.code` values that map onto a known keysym. */
export const CODE_TO_KEY_ID: Record<string, string> = Object.fromEntries(
  Object.values(KEYS).map((key) => [key.code, key.id]),
);

export function isModifierKey(id: string): boolean {
  return MODIFIER_IDS.has(id);
}

/**
 * Drops duplicate and unknown keys, keeps modifier order stable, and refuses
 * shortcuts that have no non-modifier key.
 */
export function normalizeShortcutKeys(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const keys: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const id = raw.trim();
    if (!id || keys.includes(id)) continue;
    if (id !== 'Mod' && !KEYS[id]) continue;
    keys.push(id);
    if (keys.length > MAX_KEYS) return null;
  }
  if (!keys.length) return null;
  if (!keys.some((id) => !isModifierKey(id))) return null;
  return keys;
}

export function sanitizeCustomShortcuts(
  value: unknown,
  fallbackLabel?: (keys: string[]) => string,
): CustomShortcut[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const shortcuts: CustomShortcut[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const keys = normalizeShortcutKeys(record.keys);
    if (!keys) continue;
    const signature = keys.join('+');
    if (seen.has(signature)) continue;
    seen.add(signature);
    const rawId = typeof record.id === 'string' ? record.id.trim() : '';
    const id = rawId && !/[\s]/.test(rawId) && !shortcuts.some((entry) => entry.id === rawId)
      ? rawId.slice(0, 64)
      : `custom-${shortcuts.length + 1}-${signature.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
    const rawLabel = typeof record.label === 'string' ? record.label.trim() : '';
    const label = (rawLabel || fallbackLabel?.(keys) || shortcutLabel(keys)).slice(0, MAX_LABEL);
    shortcuts.push({ id, label, keys });
    if (shortcuts.length >= MAX_CUSTOM_SHORTCUTS) break;
  }
  return shortcuts;
}

/** Adds or replaces a custom shortcut by id. */
export function upsertCustomShortcut(
  list: CustomShortcut[],
  shortcut: CustomShortcut,
): CustomShortcut[] {
  const index = list.findIndex((entry) => entry.id === shortcut.id);
  if (index >= 0) {
    const next = [...list];
    next[index] = shortcut;
    return next.slice(0, MAX_CUSTOM_SHORTCUTS);
  }
  return [...list, shortcut].slice(0, MAX_CUSTOM_SHORTCUTS);
}

export function removeCustomShortcut(list: CustomShortcut[], id: string): CustomShortcut[] {
  return list.filter((entry) => entry.id !== id);
}

export function newCustomShortcutId(): string {
  const suffix = Math.random().toString(36).slice(2, 8);
  return `custom-${Date.now().toString(36)}-${suffix}`;
}
