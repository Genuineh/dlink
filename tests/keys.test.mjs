import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IME_TOGGLE,
  KEYS,
  MOD_KEY_IDS,
  NIRI_GROUPS,
  chordStrokes,
  localModMapping,
  resolveKeys,
  shortcutLabel,
  textKeys,
  typeStrokes,
} from '../lib/keys.ts';

test('niri Mod resolves to Super by default and can be remapped', () => {
  const superKeys = resolveKeys(['Mod', 'Enter'], 'super');
  assert.equal(superKeys[0].id, MOD_KEY_IDS.super);
  assert.equal(superKeys[0].keysym, 0xffeb);
  assert.equal(resolveKeys(['Mod', 'Enter'], 'alt')[0].id, MOD_KEY_IDS.alt);
  assert.equal(resolveKeys(['Mod', 'Enter'], 'ctrl')[0].id, MOD_KEY_IDS.ctrl);
  assert.equal(shortcutLabel(['Mod', 'ShiftLeft', 'KeyF']), 'Mod+Shift+F');
});

test('chords release modifiers in reverse order', () => {
  const keys = resolveKeys(['Mod', 'ShiftLeft', 'KeyF'], 'super');
  const { down, up } = chordStrokes(keys);
  assert.deepEqual(
    down.map((stroke) => stroke.keysym),
    [0xffeb, 0xffe1, KEYS.KeyF.keysym],
  );
  assert.deepEqual(
    up.map((stroke) => stroke.keysym),
    [KEYS.KeyF.keysym, 0xffe1, 0xffeb],
  );
  assert.equal(down[0].code, 'MetaLeft');
});

test('committed IME text becomes X11 keysyms by Unicode code point', () => {
  assert.deepEqual(textKeys('a中😀\n\t'), [97, 0x01004e2d, 0x0101f600, 0xff0d, 0xff09]);
  assert.equal(typeStrokes('a')[0].code, '');
});

test('local Mod alternatives map to distinct physical keys', () => {
  assert.equal(localModMapping('off'), null);
  assert.deepEqual(localModMapping('capslock'), { code: 'CapsLock', key: 'CapsLock' });
  assert.deepEqual(localModMapping('rightalt'), { code: 'AltRight', key: 'AltGraph' });
  assert.deepEqual(localModMapping('rightctrl'), { code: 'ControlRight', key: 'Control' });
});

test('the IME toggle sends Ctrl+Space', () => {
  assert.equal(shortcutLabel(IME_TOGGLE.keys), 'Ctrl+Space');
  assert.deepEqual(
    resolveKeys(IME_TOGGLE.keys, 'super').map((key) => key.code),
    ['ControlLeft', 'Space'],
  );
  assert.ok(NIRI_GROUPS.some((group) => group.shortcuts.includes(IME_TOGGLE)));
});

test('every shortcut points at a defined key and niri essentials exist', () => {
  for (const group of NIRI_GROUPS) {
    for (const shortcut of group.shortcuts) {
      assert.ok(shortcut.keys.length >= 2, shortcut.id);
      for (const key of shortcut.keys) {
        if (key !== 'Mod') assert.ok(KEYS[key], `${shortcut.id}: ${key}`);
      }
    }
  }
  assert.ok(NIRI_GROUPS.some((group) => group.shortcuts.some((item) => item.id === 'terminal')));
});
