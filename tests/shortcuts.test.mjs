import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODE_TO_KEY_ID,
  MAX_CUSTOM_SHORTCUTS,
  isModifierKey,
  normalizeShortcutKeys,
  removeCustomShortcut,
  sanitizeCustomShortcuts,
  upsertCustomShortcut,
} from '../lib/shortcuts.ts';
import { KEYS } from '../lib/keys.ts';

test('shortcut keys are normalized and must include a real key', () => {
  assert.deepEqual(normalizeShortcutKeys(['Mod', 'KeyQ']), ['Mod', 'KeyQ']);
  assert.deepEqual(normalizeShortcutKeys(['Mod', 'Mod', 'KeyQ', 'KeyQ']), ['Mod', 'KeyQ']);
  assert.deepEqual(normalizeShortcutKeys(['Mod', 'ShiftLeft', 'Enter']), ['Mod', 'ShiftLeft', 'Enter']);
  assert.equal(normalizeShortcutKeys(['Mod', 'NotAKey']), null);
  assert.equal(normalizeShortcutKeys(['Mod']), null);
  assert.equal(normalizeShortcutKeys(['ShiftLeft']), null);
  assert.equal(normalizeShortcutKeys(['Mod', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY']), null);
  assert.equal(normalizeShortcutKeys('Mod+KeyQ'), null);
  assert.equal(normalizeShortcutKeys(null), null);
});

test('modifier ids cover the keys that can stand alone in a chord', () => {
  assert.equal(isModifierKey('Mod'), true);
  assert.equal(isModifierKey('ShiftLeft'), true);
  assert.equal(isModifierKey('ControlLeft'), true);
  assert.equal(isModifierKey('KeyQ'), false);
  assert.equal(isModifierKey('Enter'), false);
});

test('physical key codes map back to key ids', () => {
  assert.equal(CODE_TO_KEY_ID.KeyQ, 'KeyQ');
  assert.equal(CODE_TO_KEY_ID.MetaLeft, 'MetaLeft');
  assert.equal(CODE_TO_KEY_ID.ArrowLeft, 'ArrowLeft');
  assert.equal(CODE_TO_KEY_ID.Digit7, 'Digit7');
  assert.equal(CODE_TO_KEY_ID.F5, 'F5');
  assert.equal(Object.keys(CODE_TO_KEY_ID).length, Object.keys(KEYS).length);
});

test('stored custom shortcuts drop corrupt and duplicate entries', () => {
  const list = sanitizeCustomShortcuts([
    { id: 'a', label: '  打开终端  ', keys: ['Mod', 'Enter'] },
    { id: 'b', keys: ['Mod', 'Enter'] },
    { id: 'c', label: 'no-op', keys: ['Mod'] },
    { id: 'd', label: 'bad', keys: ['Mod', 'Nope'] },
    null,
    { id: 'e', keys: ['ControlLeft', 'KeyC'] },
  ]);
  assert.equal(list.length, 2);
  assert.equal(list[0].label, '打开终端');
  assert.deepEqual(list[0].keys, ['Mod', 'Enter']);
  assert.equal(list[1].id, 'e');
  assert.equal(list[1].label, 'Ctrl+C');
});

test('labels fall back to the chord when none are provided', () => {
  const [entry] = sanitizeCustomShortcuts([{ keys: ['Mod', 'ShiftLeft', 'KeyF'] }]);
  assert.equal(entry.label, 'Mod+Shift+F');
});

test('custom shortcuts cap the stored list and replace by id', () => {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const many = Array.from({ length: MAX_CUSTOM_SHORTCUTS + 8 }, (_, index) => ({
    id: `s${index}`,
    label: `S${index}`,
    keys: index < 26 ? ['Mod', `Key${letters[index]}`] : ['Mod', 'ShiftLeft', `Key${letters[index - 26]}`],
  }));
  assert.equal(sanitizeCustomShortcuts(many).length, MAX_CUSTOM_SHORTCUTS);

  const initial = [{ id: 'one', label: 'One', keys: ['Mod', 'KeyA'] }];
  const replaced = upsertCustomShortcut(initial, { id: 'one', label: 'Two', keys: ['Mod', 'KeyB'] });
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].label, 'Two');
  assert.deepEqual(replaced[0].keys, ['Mod', 'KeyB']);

  const added = upsertCustomShortcut(replaced, { id: 'two', label: 'Three', keys: ['Mod', 'KeyC'] });
  assert.equal(added.length, 2);
  assert.deepEqual(removeCustomShortcut(added, 'one').map((entry) => entry.id), ['two']);
});
