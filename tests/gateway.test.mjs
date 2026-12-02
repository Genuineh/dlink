import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import {
  buildPairing,
  displayFingerprint,
  fingerprintFromPem,
  parseNameList,
  parsePortList,
  tokenPath,
} from '../gateway/lib.mjs';
import { startGateway } from '../gateway/server.mjs';

test('gateway arguments and pairing documents reject unsafe values', () => {
  assert.deepEqual(parsePortList('5900, 5901'), [5900, 5901]);
  for (const invalid of ['', '0', '70000', '5900,5900', 'x']) assert.throws(() => parsePortList(invalid));
  assert.deepEqual(parseNameList('DP-1,HDMI-A-1', 2), ['DP-1', 'HDMI-A-1']);
  assert.throws(() => parseNameList('one', 2));

  const fingerprint = 'ab'.repeat(32);
  const pairing = buildPairing({
    name: 'Desk',
    host: '192.168.1.2',
    port: 6080,
    fingerprint,
    screens: [{ name: 'DP-1', path: '/abcdefghijklmnop', port: 5900 }],
  });
  assert.equal(pairing.v, 1);
  assert.equal(pairing.fingerprint, `sha256:${fingerprint}`);
  assert.equal(pairing.screens[0].path, '/abcdefghijklmnop');
  assert.match(displayFingerprint(fingerprint), /^[A-F0-9]{2}(:[A-F0-9]{2}){31}$/);
  assert.throws(() =>
    buildPairing({
      host: 'x',
      port: 6080,
      fingerprint,
      screens: [{ path: '../etc/passwd' }],
    }),
  );
  assert.ok(tokenPath().startsWith('/'));
  assert.notEqual(tokenPath(), tokenPath());
});

function makeCertificate(dir) {
  const cert = path.join(dir, 'cert.pem');
  const key = path.join(dir, 'key.pem');
  const result = spawnSync(
    'openssl',
    [
      'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1',
      '-sha256', '-days', '1', '-nodes', '-keyout', key, '-out', cert,
      '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1',
    ],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  return { cert, key, pem: readFileSync(cert, 'utf8') };
}

test('gateway proxies only approved TLS routes to loopback VNC', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dlink-gateway-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const certificate = makeCertificate(dir);

  const echo = net.createServer((socket) => socket.pipe(socket));
  await new Promise((resolve) => echo.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => echo.close(resolve)));
  const echoPort = echo.address().port;

  const gateway = await startGateway({
    cert: certificate.cert,
    key: certificate.key,
    screens: [{ name: 'Echo', port: echoPort, path: '/approvedroute1234' }],
    bind: '127.0.0.1',
    port: 0,
    logger: { info() {} },
  });
  t.after(() => gateway.close());
  assert.equal(gateway.fingerprint, fingerprintFromPem(certificate.pem));

  const ws = new WebSocket(`wss://127.0.0.1:${gateway.port}/approvedroute1234`, {
    rejectUnauthorized: false,
  });
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  ws.send(Buffer.from('hello-vnc'));
  const echoed = await new Promise((resolve, reject) => {
    ws.once('message', (data) => resolve(Buffer.from(data)));
    ws.once('close', () => reject(new Error('closed before echo')));
  });
  assert.equal(echoed.toString(), 'hello-vnc');
  ws.close();

  const denied = new WebSocket(`wss://127.0.0.1:${gateway.port}/notapproved1234`, {
    rejectUnauthorized: false,
  });
  const deniedError = await new Promise((resolve) => {
    denied.once('open', () => resolve(null));
    denied.once('error', resolve);
  });
  assert.ok(deniedError, 'unknown path must not connect');
  denied.terminate();
});
