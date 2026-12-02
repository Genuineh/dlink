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
  assert.equal(sanitizeSettings({ modKey: 'hyper', quality: 'ultra' }).modKey, 'super');
  assert.equal(QUALITY_PRESETS.fast.qualityLevel, 3);
});

test('merging profiles updates the same pinned endpoint instead of duplicating it', () => {
  const renamed = { ...profile, name: 'Renamed' };
  const other = { ...profile, id: 'two', url: 'wss://host:6080/zyxwvuts' };
  const merged = mergeProfiles([profile], [renamed, other]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((item) => item.id === 'one')?.name, 'Renamed');
});
