import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, chmodSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { X509Certificate } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  buildPairing,
  createAccess,
  fingerprintFromPem,
  hasFlag,
  parseNameList,
  parsePortList,
  randomPassword,
  readFlag,
  tokenPath,
} from './lib.mjs';

function detectHost() {
  const interfaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const address of addresses ?? []) {
      if (address.family !== 'IPv4' || address.internal) continue;
      candidates.push({ name, address: address.address });
    }
  }
  const preferred = candidates.find(
    (item) => !/^(docker|veth|br-|virbr|zt|tailscale|tun|wg)/i.test(item.name),
  );
  return (preferred ?? candidates[0])?.address ?? '127.0.0.1';
}

function ensureCertificate(stateDir, host, bind, days) {
  const certPath = path.join(stateDir, 'cert.pem');
  const keyPath = path.join(stateDir, 'key.pem');
  if (existsSync(certPath) && existsSync(keyPath)) {
    return { certPath, keyPath };
  }
  const sans = ['DNS:localhost', 'IP:127.0.0.1'];
  const addSan = (value) => {
    const entry = net.isIP(value) ? `IP:${value}` : `DNS:${value}`;
    if (!sans.includes(entry)) sans.push(entry);
  };
  if (host && host !== '127.0.0.1' && host !== 'localhost') addSan(host);
  if (bind && bind !== '0.0.0.0' && bind !== '::' && net.isIP(bind)) addSan(bind);

  const result = spawnSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'ec',
      '-pkeyopt',
      'ec_paramgen_curve:prime256v1',
      '-sha256',
      '-days',
      String(days),
      '-nodes',
      '-keyout',
      keyPath,
      '-out',
      certPath,
      '-subj',
      '/CN=DLink Gateway',
      '-addext',
      `subjectAltName=${sans.join(',')}`,
      '-addext',
      'keyUsage=critical,digitalSignature,keyEncipherment',
      '-addext',
      'extendedKeyUsage=serverAuth',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(`openssl 生成证书失败（需要 OpenSSL 3+）：${result.stderr || result.error?.message || 'unknown'}`);
  }
  chmodSync(keyPath, 0o600);
  chmodSync(certPath, 0o644);
  return { certPath, keyPath };
}

function main() {
  const argv = process.argv.slice(2);
  const stateDir = path.resolve(
    readFlag(argv, 'state', fileURLToPath(new URL('./.state/', import.meta.url))),
  );
  const force = hasFlag(argv, 'force');
  const ports = parsePortList(readFlag(argv, 'ports', '5900'));
  const names = parseNameList(readFlag(argv, 'names'), ports.length);
  const gatewayPort = Number(readFlag(argv, 'gateway-port', 6080));
  if (!Number.isInteger(gatewayPort) || gatewayPort < 1 || gatewayPort > 65535) {
    throw new Error('--gateway-port 无效。');
  }
  const name = readFlag(argv, 'name', 'DLink');
  const bind = readFlag(argv, 'bind', '0.0.0.0');
  const host = readFlag(argv, 'host', detectHost());
  const days = Number(readFlag(argv, 'days', 825));
  if (!Number.isInteger(days) || days < 1 || days > 3650) throw new Error('--days 无效。');

  mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  try {
    chmodSync(stateDir, 0o700);
  } catch {
    // Best effort; the secrets are still mode 0600 below.
  }

  const routesPath = path.join(stateDir, 'routes.json');
  let previous = null;
  if (existsSync(routesPath)) {
    try {
      previous = JSON.parse(readFileSync(routesPath, 'utf8'));
    } catch {
      previous = null;
    }
  }
  if (previous && !force) {
    const previousPorts = previous.screens?.map((screen) => screen.port) ?? [];
    if (previousPorts.length !== ports.length || previousPorts.some((port, index) => port !== ports[index])) {
      throw new Error('已存在的状态使用了不同的 VNC 端口；添加 --force 重新生成令牌和证书。');
    }
  }

  const screens = ports.map((port, index) => ({
    name: names[index],
    port,
    path: force ? tokenPath() : previous?.screens?.[index]?.path ?? tokenPath(),
    simplePath: force ? tokenPath() : previous?.screens?.[index]?.simplePath ?? tokenPath(),
  }));

  const accessUser = readFlag(argv, 'user', previous?.access?.user ?? 'dlink');
  const explicitPassword = readFlag(argv, 'password', undefined);
  let access = previous?.access;
  let shownPassword = null;
  if (explicitPassword !== undefined) {
    access = createAccess(accessUser, explicitPassword);
    shownPassword = explicitPassword;
  } else if (!access || access.user !== accessUser) {
    shownPassword = randomPassword();
    access = createAccess(accessUser, shownPassword);
  }

  const { certPath, keyPath } = ensureCertificate(stateDir, host, bind, days);
  const certPem = readFileSync(certPath, 'utf8');
  const fingerprint = fingerprintFromPem(certPem);
  const fingerprintLabel = `sha256:${fingerprint.match(/.{2}/g).join(':').toUpperCase()}`;

  const routes = {
    v: 1,
    name,
    host,
    port: gatewayPort,
    bind,
    fingerprint: fingerprintLabel,
    access,
    screens,
  };
  const pairing = buildPairing({
    name,
    host,
    port: gatewayPort,
    fingerprint,
    screens,
  });

  writeFileSync(routesPath, `${JSON.stringify(routes, null, 2)}\n`, { mode: 0o600 });
  chmodSync(routesPath, 0o600);
  const pairingPath = path.join(stateDir, 'pairing.json');
  writeFileSync(pairingPath, `${JSON.stringify(pairing, null, 2)}\n`, { mode: 0o600 });
  chmodSync(pairingPath, 0o600);
  const accessPath = path.join(stateDir, 'access.txt');
  if (shownPassword) {
    writeFileSync(accessPath, `user=${accessUser}\npassword=${shownPassword}\n`, { mode: 0o600 });
    chmodSync(accessPath, 0o600);
  }
  if (!existsSync(accessPath)) {
    console.log(`Warning: ${accessPath} is missing. Use --password to set a new access password.`);
  }

  const certificate = new X509Certificate(certPem);
  console.log('DLink gateway configured.\n');
  console.log(`Certificate   ${fingerprintLabel}`);
  console.log(`Valid until   ${certificate.validTo}`);
  console.log(`Screens       ${screens.map((screen) => `${screen.name}:${screen.port}`).join(', ')}`);
  console.log(`Access user   ${accessUser}`);
  if (shownPassword) console.log(`Access pass   ${shownPassword}`);
  console.log(`Access file   ${accessPath}`);
  console.log(`Pairing file  ${pairingPath}`);
  console.log(`Listen        ${bind}:${gatewayPort}`);
  console.log('\nNext steps:');
  console.log('  1. pnpm gateway');
  console.log(`  2. In DLink, enter ${host}:${gatewayPort}, user ${accessUser}, and the access password.`);
  console.log('  3. Advanced: import the pairing file for token-only access.');
  if (host === '127.0.0.1' || host === 'localhost') {
    console.log('\nWarning: pairing host is loopback. Android cannot reach it; re-run with --host <LAN-IP>.');
  }
  console.log('\naccess.txt and pairing.json contain secrets. Keep them private; rotate with --force.');
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  try {
    main();
  } catch (error) {
    console.error(`DLink setup failed: ${error.message}`);
    process.exit(1);
  }
}
