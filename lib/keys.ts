export type ModKey = 'super' | 'alt' | 'ctrl';

/**
 * Local key forwarded as the remote niri Mod while a screen is focused.
 * Windows swallows `Win+…` combinations before the app sees them, so physical
 * keyboard users on Windows need a non-intercepted substitute.
 */
export type LocalModKey = 'off' | 'capslock' | 'rightalt' | 'rightctrl';

export const LOCAL_MOD_LABELS: Record<LocalModKey, string> = {
  off: '关闭',
  capslock: 'CapsLock',
  rightalt: '右 Alt',
  rightctrl: '右 Ctrl',
};

export const LOCAL_MOD_KEYS: LocalModKey[] = ['off', 'capslock', 'rightalt', 'rightctrl'];

export interface KeyDef {
  id: string;
  label: string;
  keysym: number;
  code: string;
  modifier?: ModKey | 'shift';
  width?: number;
  sublabel?: string;
}

export interface KeyStroke {
  keysym: number;
  code: string;
}

export interface Shortcut {
  id: string;
  label: string;
  keys: string[];
}

export interface ShortcutGroup {
  id: string;
  label: string;
  shortcuts: Shortcut[];
}

export const MOD_KEY_IDS: Record<ModKey, string> = {
  super: 'MetaLeft',
  alt: 'AltLeft',
  ctrl: 'ControlLeft',
};

/**
 * Maps a local key event to the remote Mod key. Used on Windows, where the
 * OS swallows `Win+…` combinations before the app can forward them.
 */
export function localModMapping(localMod: LocalModKey): { code: string; key: string } | null {
  switch (localMod) {
    case 'capslock':
      return { code: 'CapsLock', key: 'CapsLock' };
    case 'rightalt':
      return { code: 'AltRight', key: 'AltGraph' };
    case 'rightctrl':
      return { code: 'ControlRight', key: 'Control' };
    default:
      return null;
  }
}

export const MOD_LABELS: Record<ModKey, string> = {
  super: 'Super',
  alt: 'Alt',
  ctrl: 'Ctrl',
};

function letterKeys(): Record<string, KeyDef> {
  const out: Record<string, KeyDef> = {};
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    const upper = letter.toUpperCase();
    out[`Key${upper}`] = {
      id: `Key${upper}`,
      label: upper,
      keysym: letter.charCodeAt(0),
      code: `Key${upper}`,
    };
  }
  return out;
}

function digitKeys(): Record<string, KeyDef> {
  const out: Record<string, KeyDef> = {};
  for (let digit = 0; digit <= 9; digit += 1) {
    out[`Digit${digit}`] = {
      id: `Digit${digit}`,
      label: String(digit),
      keysym: String(digit).charCodeAt(0),
      code: `Digit${digit}`,
    };
  }
  return out;
}

function functionKeys(): Record<string, KeyDef> {
  const out: Record<string, KeyDef> = {};
  for (let index = 1; index <= 12; index += 1) {
    out[`F${index}`] = {
      id: `F${index}`,
      label: `F${index}`,
      keysym: 0xffbe + index - 1,
      code: `F${index}`,
    };
  }
  return out;
}

export const KEYS: Record<string, KeyDef> = {
  ...letterKeys(),
  ...digitKeys(),
  ...functionKeys(),

  Escape: { id: 'Escape', label: 'Esc', keysym: 0xff1b, code: 'Escape', width: 1.15 },
  Tab: { id: 'Tab', label: 'Tab', keysym: 0xff09, code: 'Tab', width: 1.35 },
  CapsLock: { id: 'CapsLock', label: 'Caps', keysym: 0xffe5, code: 'CapsLock', width: 1.55 },
  Backspace: { id: 'Backspace', label: '⌫', keysym: 0xff08, code: 'Backspace', width: 1.9 },
  Enter: { id: 'Enter', label: 'Enter', keysym: 0xff0d, code: 'Enter', width: 2.1 },
  Delete: { id: 'Delete', label: 'Del', keysym: 0xffff, code: 'Delete' },
  Insert: { id: 'Insert', label: 'Ins', keysym: 0xff63, code: 'Insert' },
  Home: { id: 'Home', label: 'Home', keysym: 0xff50, code: 'Home' },
  End: { id: 'End', label: 'End', keysym: 0xff57, code: 'End' },
  PageUp: { id: 'PageUp', label: 'PgUp', keysym: 0xff55, code: 'PageUp' },
  PageDown: { id: 'PageDown', label: 'PgDn', keysym: 0xff56, code: 'PageDown' },
  PrintScreen: { id: 'PrintScreen', label: 'PrtSc', keysym: 0xff61, code: 'PrintScreen' },
  Space: { id: 'Space', label: 'Space', keysym: 0x20, code: 'Space', width: 5.2 },
  ArrowLeft: { id: 'ArrowLeft', label: '←', keysym: 0xff51, code: 'ArrowLeft', width: 1.2 },
  ArrowUp: { id: 'ArrowUp', label: '↑', keysym: 0xff52, code: 'ArrowUp', width: 1.2 },
  ArrowDown: { id: 'ArrowDown', label: '↓', keysym: 0xff54, code: 'ArrowDown', width: 1.2 },
  ArrowRight: { id: 'ArrowRight', label: '→', keysym: 0xff53, code: 'ArrowRight', width: 1.2 },

  ShiftLeft: { id: 'ShiftLeft', label: 'Shift', keysym: 0xffe1, code: 'ShiftLeft', modifier: 'shift', width: 2.1 },
  ShiftRight: { id: 'ShiftRight', label: 'Shift', keysym: 0xffe1, code: 'ShiftRight', modifier: 'shift', width: 2.1 },
  ControlLeft: { id: 'ControlLeft', label: 'Ctrl', keysym: 0xffe3, code: 'ControlLeft', modifier: 'ctrl', width: 1.35 },
  AltLeft: { id: 'AltLeft', label: 'Alt', keysym: 0xffe9, code: 'AltLeft', modifier: 'alt', width: 1.35 },
  MetaLeft: { id: 'MetaLeft', label: 'Mod', keysym: 0xffeb, code: 'MetaLeft', modifier: 'super', width: 1.4, sublabel: 'Super' },

  Minus: { id: 'Minus', label: '-', keysym: 0x2d, code: 'Minus' },
  Equal: { id: 'Equal', label: '=', keysym: 0x3d, code: 'Equal' },
  BracketLeft: { id: 'BracketLeft', label: '[', keysym: 0x5b, code: 'BracketLeft' },
  BracketRight: { id: 'BracketRight', label: ']', keysym: 0x5d, code: 'BracketRight' },
  Backslash: { id: 'Backslash', label: '\\', keysym: 0x5c, code: 'Backslash', width: 1.3 },
  Semicolon: { id: 'Semicolon', label: ';', keysym: 0x3b, code: 'Semicolon' },
  Quote: { id: 'Quote', label: "'", keysym: 0x27, code: 'Quote' },
  Comma: { id: 'Comma', label: ',', keysym: 0x2c, code: 'Comma' },
  Period: { id: 'Period', label: '.', keysym: 0x2e, code: 'Period' },
  Slash: { id: 'Slash', label: '/', keysym: 0x2f, code: 'Slash' },
  Backquote: { id: 'Backquote', label: '`', keysym: 0x60, code: 'Backquote' },
};

export const COMPACT_ROWS: string[][] = [
  ['Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Backspace'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Enter'],
  ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'ShiftRight'],
  ['ControlLeft', 'MetaLeft', 'AltLeft', 'Space', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
];

export const FULL_ROWS: string[][] = [
  ['Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal', 'Backspace'],
  ['Tab', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'],
  ['CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Enter'],
  ['ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Comma', 'Period', 'Slash', 'ShiftRight'],
  ['ControlLeft', 'MetaLeft', 'AltLeft', 'Space', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],
];

export const FUNCTION_ROW: string[] = [
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'PrintScreen', 'Insert', 'Home', 'PageUp', 'PageDown', 'End', 'Delete',
];

/**
 * Remote input-method toggle. Ctrl+Space is the default trigger for fcitx5
 * and ibus; users with another trigger can add it as a custom shortcut.
 */
export const IME_TOGGLE: Shortcut = { id: 'ime-toggle', label: '中/英', keys: ['ControlLeft', 'Space'] };

export const NIRI_GROUPS: ShortcutGroup[] = [
  {
    id: 'essentials',
    label: '常用',
    shortcuts: [
      IME_TOGGLE,
      { id: 'terminal', label: '终端', keys: ['Mod', 'Enter'] },
      { id: 'close', label: '关闭窗口', keys: ['Mod', 'KeyQ'] },
      { id: 'overview', label: '总览', keys: ['Mod', 'KeyO'] },
      { id: 'fullscreen', label: '全屏', keys: ['Mod', 'ShiftLeft', 'KeyF'] },
      { id: 'maximize', label: '最大化列', keys: ['Mod', 'KeyF'] },
      { id: 'tabbed', label: '标签列', keys: ['Mod', 'KeyW'] },
      { id: 'width', label: '列宽', keys: ['Mod', 'KeyR'] },
    ],
  },
  {
    id: 'focus',
    label: '焦点',
    shortcuts: [
      { id: 'focus-left', label: '左', keys: ['Mod', 'KeyH'] },
      { id: 'focus-down', label: '下', keys: ['Mod', 'KeyJ'] },
      { id: 'focus-up', label: '上', keys: ['Mod', 'KeyK'] },
      { id: 'focus-right', label: '右', keys: ['Mod', 'KeyL'] },
      { id: 'move-left', label: '移列左', keys: ['Mod', 'ShiftLeft', 'KeyH'] },
      { id: 'move-down', label: '移列下', keys: ['Mod', 'ShiftLeft', 'KeyJ'] },
      { id: 'move-up', label: '移列上', keys: ['Mod', 'ShiftLeft', 'KeyK'] },
      { id: 'move-right', label: '移列右', keys: ['Mod', 'ShiftLeft', 'KeyL'] },
    ],
  },
  {
    id: 'workspace',
    label: '工作区',
    shortcuts: [
      { id: 'ws-1', label: '1', keys: ['Mod', 'Digit1'] },
      { id: 'ws-2', label: '2', keys: ['Mod', 'Digit2'] },
      { id: 'ws-3', label: '3', keys: ['Mod', 'Digit3'] },
      { id: 'ws-4', label: '4', keys: ['Mod', 'Digit4'] },
      { id: 'ws-down', label: '下一工作区', keys: ['Mod', 'PageDown'] },
      { id: 'ws-up', label: '上一工作区', keys: ['Mod', 'PageUp'] },
    ],
  },
  {
    id: 'columns',
    label: '窗口',
    shortcuts: [
      { id: 'consume', label: '并入列', keys: ['Mod', 'Comma'] },
      { id: 'expel', label: '移出列', keys: ['Mod', 'Period'] },
      { id: 'center', label: '居中列', keys: ['Mod', 'KeyC'] },
      { id: 'focus-prev', label: '上一窗口', keys: ['AltLeft', 'Tab'] },
    ],
  },
];

export function allShortcuts(): Shortcut[] {
  return NIRI_GROUPS.flatMap((group) => group.shortcuts);
}

export function resolveKeys(keys: string[], modKey: ModKey): KeyDef[] {
  return keys.map((id) => {
    const actualId = id === 'Mod' ? MOD_KEY_IDS[modKey] : id;
    const key = KEYS[actualId];
    if (!key) throw new Error(`未知按键: ${actualId}`);
    return key;
  });
}

export function shortcutLabel(keys: string[]): string {
  return keys.map((id) => (id === 'Mod' ? 'Mod' : KEYS[id]?.label ?? id)).join('+');
}

export function chordStrokes(keys: KeyDef[]): { down: KeyStroke[]; up: KeyStroke[] } {
  const down = keys.map((key) => ({ keysym: key.keysym, code: key.code }));
  return { down, up: [...down].reverse() };
}

/** Unicode keysyms use the 0x01000000 range, as defined by X11. */
export function textKeys(text: string): number[] {
  return Array.from(text, (character) => {
    if (character === '\n') return 0xff0d;
    if (character === '\t') return 0xff09;
    const code = character.codePointAt(0) ?? 0;
    return code <= 255 ? code : 0x01000000 + code;
  });
}

export function typeStrokes(text: string): KeyStroke[] {
  return textKeys(text).map((keysym) => ({ keysym, code: '' }));
}
