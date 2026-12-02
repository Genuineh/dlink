import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeFingerprint,
  formatFingerprint,
  splitEndpoint,
  parsePairing,
  pairingScreens,
} from '../lib/endpoint.ts';

const FP = 'aa'.repeat(32);

test('fingerprints accept OpenSSL and pairing formats, reject weak input', () => {
  assert.equal(normalizeFingerprint(FP), FP);
  assert.equal(normalizeFingerprint(`sha256:${FP.toUpperCase()}`), FP);
  assert.equal(normalizeFingerprint(`SHA256 Fingerprint=${FP.match(/.{2}/g).join(':').toUpperCase()}`), FP);
  assert.match(formatFingerprint(FP), /^[0-9a-f]{4} /);
  for (const bad of ['', 'abc', 'x'.repeat(64), 'sha256:']) assert.throws(() => normalizeFingerprint(bad));
});

test('endpoints must be wss with a gateway path and no embedded secrets', () => {
  assert.deepEqual(splitEndpoint('wss://host:6080/abcdefgh'), {
    url: 'wss://host:6080/abcdefgh',
    host: 'host',
    port: 6080,
    path: '/abcdefgh',
  });
  assert.equal(splitEndpoint('wss://[fd00::1]:6080/abcdefgh').host, 'fd00::1');
  for (const url of [
    'ws://host',
    'https://host',
    'wss://name:secret@host/x',
    'wss://host/#x',
    'wss://host/x?token=1',
    'wss://host/',
  ]) {
    assert.throws(() => splitEndpoint(url), undefined, url);
  }
});

const pairing = {
  v: 1,
  name: 'Studio',
  host: '192.168.1.20',
  port: 6080,
  fingerprint: `sha256:${FP}`,
  screens: [
    { name: 'DP-1', path: '/aaaaaaaaaaaaaaaaaaaaaaaa' },
    { name: 'HDMI-A-1', path: '/bbbbbbbbbbbbbbbbbbbbbbbb', vncUsername: 'me' },
  ],
};

test('pairing documents expand into one secure endpoint per screen', () => {
  const parsed = parsePairing(JSON.stringify(pairing));
  assert.equal(parsed.fingerprint, FP);
  const screens = pairingScreens(parsed);
  assert.deepEqual(
    screens.map((screen) => screen.url),
    [
      'wss://192.168.1.20:6080/aaaaaaaaaaaaaaaaaaaaaaaa',
      'wss://192.168.1.20:6080/bbbbbbbbbbbbbbbbbbbbbbbb',
    ],
  );
  assert.equal(screens[1].vncUsername, 'me');
  assert.equal(screens[0].gatewayName, 'Studio');
});

test('pairing rejects versions, bad hosts, duplicate paths and unsafe screens', () => {
  const mutate = (patch) => JSON.stringify({ ...pairing, ...patch });
  assert.throws(() => parsePairing('not json'));
  assert.throws(() => parsePairing(mutate({ v: 2 })));
  assert.throws(() => parsePairing(mutate({ host: 'http://evil' })));
  assert.throws(() => parsePairing(mutate({ port: 70000 })));
  assert.throws(() => parsePairing(mutate({ fingerprint: 'nope' })));
  assert.throws(() => parsePairing(mutate({ screens: [] })));
  assert.throws(() =>
    parsePairing(
      mutate({
        screens: [
          { name: 'a', path: '/aaaaaaaaaaaaaaaaaaaaaaaa' },
          { name: 'b', path: '/aaaaaaaaaaaaaaaaaaaaaaaa' },
        ],
      }),
    ),
  );
  assert.throws(() => parsePairing(mutate({ screens: [{ name: 'a', path: '/../../etc/passwd' }] })));
});
