import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  QUALITY_PRESETS,
  mergeProfiles,
  sanitizeProfiles,
  sanitizeSettings,
} from '../lib/model.ts';

const FP = 'ab'.repeat(32);
const profile = {
  id: 'one',
  name: 'Desk',
  url: 'wss://host:6080/abcdefgh',
  fingerprint: FP,
  gatewayName: 'DLink',
  createdAt: 1,
};

test('stored profiles drop corrupt, duplicate and insecure entries', () => {
  const result = sanitizeProfiles([
    profile,
    { ...profile, id: 'duplicate-endpoint' },
    { ...profile, id: 'bad-url', url: 'ws://host/x' },
    { ...profile, id: 'bad-pin', fingerprint: 'abc' },
    { ...profile, id: 'two', url: 'wss://host:6080/zyxwvuts', name: '  Second  ' },
    null,
  ]);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'one');
  assert.equal(result[1].name, 'Second');
  assert.equal(result[1].gatewayName, 'DLink');
});

test('settings are merged with validation and safe defaults', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  const merged = sanitizeSettings({
    modKey: 'alt',
    quality: 'fast',
    grid: 'grid',
    scaleMode: 'actual',
    haptics: false,
    broadcastInput: true,
    stickyModifiers: 'yes',
  });
  assert.equal(merged.modKey, 'alt');
  assert.equal(merged.quality, 'fast');
  assert.equal(merged.grid, 'grid');
  assert.equal(merged.scaleMode, 'actual');
  assert.equal(merged.haptics, false);
  assert.equal(merged.broadcastInput, true);
  assert.equal(merged.stickyModifiers, DEFAULT_SETTINGS.stickyModifiers);
  assert.equal(merged.localMod, 'off');
  assert.equal(sanitizeSettings({ localMod: 'capslock' }).localMod, 'capslock');
  assert.equal(sanitizeSettings({ localMod: 'rightalt' }).localMod, 'rightalt');
  assert.equal(sanitizeSettings({ localMod: 'hyper' }).localMod, 'off');
  assert.equal(sanitizeSettings({ modKey: 'hyper', quality: 'ultra' }).modKey, 'super');
  assert.equal(QUALITY_PRESETS.fast.qualityLevel, 3);
});

test('input bridge preferences are validated and persisted', () => {
  assert.equal(DEFAULT_SETTINGS.inputMode, 'auto');
  assert.equal(DEFAULT_SETTINGS.inputTerminal, false);
  assert.equal(DEFAULT_SETTINGS.inputSendEnter, true);
  const merged = sanitizeSettings({ inputMode: 'paste', inputTerminal: true, inputSendEnter: false });
  assert.equal(merged.inputMode, 'paste');
  assert.equal(merged.inputTerminal, true);
  assert.equal(merged.inputSendEnter, false);
  assert.equal(sanitizeSettings({ inputMode: 'paste' }).inputMode, 'paste');
  assert.equal(sanitizeSettings({ inputMode: 'type' }).inputMode, 'type');
  assert.equal(sanitizeSettings({ inputMode: 'weird' }).inputMode, 'auto');
  assert.equal(sanitizeSettings({ inputTerminal: 'yes' }).inputTerminal, false);
});

test('merging profiles updates the same pinned endpoint instead of duplicating it', () => {
  const renamed = { ...profile, name: 'Renamed' };
  const other = { ...profile, id: 'two', url: 'wss://host:6080/zyxwvuts' };
  const merged = mergeProfiles([profile], [renamed, other]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item.id === 'one')?.name, 'Renamed');
});

import { machinesFromProfiles, mergeMachines, runtimeScreens, sanitizeMachines, stepScreenIndex } from '../lib/model.ts';

const machine = {
  id: 'desk',
  name: 'Desk',
  host: '192.168.0.110',
  port: 6080,
  fingerprint: FP,
  username: 'dlink',
  kind: 'login',
  screens: [
    { name: 'HDMI-A-1', path: '/abcdefgh' },
    { name: 'HDMI-A-2', path: '/zyxwvuts' },
  ],
  createdAt: 1,
};

test('machines group screens and build secure runtime URLs', () => {
  const machines = sanitizeMachines([machine]);
  assert.equal(machines.length, 1);
  const screens = runtimeScreens(machines[0]);
  assert.deepEqual(screens.map((screen) => screen.url), [
    'wss://192.168.0.110:6080/abcdefgh',
    'wss://192.168.0.110:6080/zyxwvuts',
  ]);
  assert.deepEqual(machinesFromProfiles([
    { id: 'a', name: 'HDMI-A-1', url: 'wss://host:6080/abcdefgh', fingerprint: FP, gatewayName: 'Desk', createdAt: 1 },
    { id: 'b', name: 'HDMI-A-2', url: 'wss://host:6080/zyxwvuts', fingerprint: FP, gatewayName: 'Desk', createdAt: 2 },
  ]).map((item) => ({ kind: item.kind, screens: item.screens.length })), [{ kind: 'pairing', screens: 2 }]);
});

test('machine validation drops bad paths, pins and duplicate machines', () => {
  assert.equal(sanitizeMachines([{ ...machine, fingerprint: 'bad' }]).length, 0);
  assert.equal(sanitizeMachines([{ ...machine, screens: [{ name: 'x', path: '../etc' }] }]).length, 0);
  assert.equal(sanitizeMachines([{ ...machine, port: 0 }]).length, 0);
  const duplicate = sanitizeMachines([machine, { ...machine, id: 'other' }]);
  assert.equal(duplicate.length, 1);
});

test('merging machines keeps the saved id and updates screen paths', () => {
  const updated = { ...machine, screens: [{ name: 'HDMI-A-2', path: '/newpath12' }] };
  const merged = mergeMachines(sanitizeMachines([machine]), [updated]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'desk');
  assert.equal(merged[0].screens[0].path, '/newpath12');
});

test('screen stepping wraps in both directions and is safe for one screen', () => {
  assert.equal(stepScreenIndex(0, 2, 1), 1);
  assert.equal(stepScreenIndex(1, 2, 1), 0);
  assert.equal(stepScreenIndex(0, 2, -1), 1);
  assert.equal(stepScreenIndex(2, 3, 1), 0);
  assert.equal(stepScreenIndex(5, 0, 1), 0);
  assert.equal(stepScreenIndex(0, 3, -4), 2);
});
