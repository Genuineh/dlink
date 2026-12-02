import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import net from 'node:net';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import {
  buildPairing,
  createAccess,
  displayFingerprint,
  fingerprintFromPem,
  parseNameList,
  parsePortList,
  tokenPath,
  verifyAccess,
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


function httpsGet(port, pathname, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      { host: '127.0.0.1', port, path: pathname, rejectUnauthorized: false, headers },
      (response) => {
        let body = '';
        response.on('data', (chunk) => { body += chunk; });
        response.on('end', () => resolve({ status: response.statusCode, body }));
      },
    );
    request.on('error', reject);
  });
}

test('simple connect info and Basic-auth WSS routes', async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dlink-access-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const certificate = makeCertificate(dir);
  const access = createAccess('dlink', 'correct-horse-42');
  assert.equal(verifyAccess(access, 'dlink', 'correct-horse-42'), true);
  assert.equal(verifyAccess(access, 'dlink', 'wrong-password'), false);
  assert.equal(verifyAccess(access, 'other', 'correct-horse-42'), false);

  const echo = net.createServer((socket) => socket.pipe(socket));
  await new Promise((resolve) => echo.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => echo.close(resolve)));
  const echoPort = echo.address().port;

  const gateway = await startGateway({
    cert: certificate.cert,
    key: certificate.key,
    name: 'Test Desk',
    access,
    screens: [{
      name: 'Display 1',
      port: echoPort,
      path: '/pairroute1234',
      simplePath: '/simpleroute1234',
    }],
    bind: '127.0.0.1',
    port: 0,
    logger: { info() {} },
  });
  t.after(() => gateway.close());

  const info = await httpsGet(gateway.port, '/api/info');
  assert.equal(info.status, 200);
  const document = JSON.parse(info.body);
  assert.equal(document.access, true);
  assert.equal(document.name, 'Test Desk');
  assert.deepEqual(document.screens, [{ name: 'Display 1', path: '/simpleroute1234' }]);

  const denied = await httpsGet(gateway.port, '/api/auth');
  assert.equal(denied.status, 401);
  const accepted = await httpsGet(gateway.port, '/api/auth', {
    authorization: `Basic ${Buffer.from('dlink:correct-horse-42').toString('base64')}`,
  });
  assert.equal(accepted.status, 204);

  const ws = new WebSocket(`wss://127.0.0.1:${gateway.port}/simpleroute1234`, {
    rejectUnauthorized: false,
    headers: {
      authorization: `Basic ${Buffer.from('dlink:correct-horse-42').toString('base64')}`,
    },
  });
  await new Promise((resolve, reject) => {
    ws.once('open', resolve);
    ws.once('error', reject);
  });
  ws.send(Buffer.from('access-ok'));
  const echoed = await new Promise((resolve, reject) => {
    ws.once('message', (data) => resolve(Buffer.from(data)));
    ws.once('close', () => reject(new Error('closed before echo')));
  });
  assert.equal(echoed.toString(), 'access-ok');
  ws.close();

  const deniedWs = new WebSocket(`wss://127.0.0.1:${gateway.port}/simpleroute1234`, {
    rejectUnauthorized: false,
  });
  const error = await new Promise((resolve) => {
    deniedWs.once('open', () => resolve(null));
    deniedWs.once('error', resolve);
  });
  assert.ok(error, 'simple route must require Basic auth');
  deniedWs.terminate();
});
