import { randomBytes, scryptSync, timingSafeEqual, X509Certificate } from 'node:crypto';

export const PAIRING_VERSION = 1;

export function parsePortList(value) {
  const ports = String(value ?? '')
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((port) => Number.isFinite(port));
  if (!ports.length || ports.some((port) => !Number.isInteger(port) || port < 1 || port > 65535)) {
    throw new Error('端口列表必须是逗号分隔的 1–65535 整数。');
  }
  if (new Set(ports).size !== ports.length) {
    throw new Error('端口列表不能重复。');
  }
  return ports;
}

export function parseNameList(value, count) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return Array.from({ length: count }, (_, index) => `Screen ${index + 1}`);
  }
  const names = String(value)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (names.length !== count || names.some((name) => name.length > 48)) {
    throw new Error(`--names 必须提供 ${count} 个不超过 48 字符的名称。`);
  }
  return names;
}

export function tokenPath(prefix = '') {
  return `/${prefix}${randomBytes(24).toString('base64url')}`;
}

export function isTokenPath(value) {
  return typeof value === 'string' && /^\/[A-Za-z0-9_-]{8,128}$/.test(value);
}

export function normalizeFingerprint(value) {
  let text = String(value ?? '').trim();
  text = text.replace(/^sha-?256\s*/i, '');
  text = text.replace(/^fingerprint\s*[:=]\s*/i, '');
  text = text.replace(/[^0-9a-f]/gi, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(text)) {
    throw new Error('不是有效的 SHA-256 指纹。');
  }
  return text;
}

export function fingerprintFromPem(pem) {
  return normalizeFingerprint(new X509Certificate(pem).fingerprint256);
}

export function displayFingerprint(fingerprint) {
  return normalizeFingerprint(fingerprint).match(/.{2}/g).join(':').toUpperCase();
}

export function randomPassword() {
  return randomBytes(9).toString('base64url');
}

export function createAccess(user, password) {
  const cleanUser = String(user ?? '').trim();
  if (!cleanUser || cleanUser.length > 64 || cleanUser.includes(':') || /[\s\x00-\x1f]/.test(cleanUser)) {
    throw new Error('访问账号必须为 1–64 个字符，且不能包含冒号或空白。');
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 256) {
    throw new Error('访问密码至少 8 位。');
  }
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return {
    user: cleanUser,
    salt: salt.toString('hex'),
    hash: hash.toString('hex'),
  };
}

export function verifyAccess(access, user, password) {
  if (!access || typeof access.user !== 'string' || typeof access.salt !== 'string' || typeof access.hash !== 'string') {
    return false;
  }
  if (typeof user !== 'string' || typeof password !== 'string') return false;
  const suppliedUser = Buffer.from(user);
  const expectedUser = Buffer.from(access.user);
  if (suppliedUser.length !== expectedUser.length || !timingSafeEqual(suppliedUser, expectedUser)) {
    return false;
  }
  let expectedHash;
  try {
    expectedHash = Buffer.from(access.hash, 'hex');
  } catch {
    return false;
  }
  if (expectedHash.length !== 32) return false;
  const actualHash = scryptSync(password, Buffer.from(access.salt, 'hex'), 32);
  return timingSafeEqual(actualHash, expectedHash);
}

export function buildPairing({ name, host, port, fingerprint, screens }) {
  const pin = normalizeFingerprint(fingerprint);
  if (!host || /[\s/\\?#@]/.test(host)) throw new Error('配对主机名无效。');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('网关端口无效。');
  if (!Array.isArray(screens) || screens.length === 0 || screens.length > 16) {
    throw new Error('画面数量必须在 1–16 之间。');
  }
  const seen = new Set();
  const cleanScreens = screens.map((screen, index) => {
    if (!isTokenPath(screen.path)) throw new Error(`画面 ${index + 1} 的路径无效。`);
    if (seen.has(screen.path)) throw new Error('画面路径重复。');
    seen.add(screen.path);
    return {
      name: String(screen.name ?? `Screen ${index + 1}`).trim().slice(0, 48) || `Screen ${index + 1}`,
      path: screen.path,
      ...(screen.port ? { port: screen.port } : {}),
    };
  });
  return {
    v: PAIRING_VERSION,
    name: String(name ?? 'DLink').trim().slice(0, 48) || 'DLink',
    host,
    port,
    fingerprint: `sha256:${pin}`,
    screens: cleanScreens,
  };
}

export function readFlag(argv, name, fallback) {
  const long = `--${name}`;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === long) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) throw new Error(`${long} 缺少值。`);
      return value;
    }
    if (arg.startsWith(`${long}=`)) return arg.slice(long.length + 1);
  }
  return fallback;
}

export function hasFlag(argv, name) {
  return argv.includes(`--${name}`);
}

export function requireScreens(screens) {
  if (!Array.isArray(screens) || screens.length === 0) throw new Error('至少需要一个画面。');
  if (screens.length > 16) throw new Error('最多支持 16 个画面。');
  const paths = new Set();
  for (const [index, screen] of screens.entries()) {
    if (!isTokenPath(screen.path)) throw new Error(`画面 ${index + 1} 的路径无效。`);
    if (screen.simplePath && !isTokenPath(screen.simplePath)) {
      throw new Error(`画面 ${index + 1} 的简单连接路径无效。`);
    }
    if (screen.simplePath && screen.simplePath === screen.path) {
      throw new Error(`画面 ${index + 1} 的配对路径与简单连接路径不能相同。`);
    }
    for (const path of [screen.path, screen.simplePath]) {
      if (!path) continue;
      if (paths.has(path)) throw new Error('画面路径重复。');
      paths.add(path);
    }
    if (!Number.isInteger(screen.port) || screen.port < 1 || screen.port > 65535) {
      throw new Error(`画面 ${index + 1} 的 VNC 端口无效。`);
    }
  }
  return screens;
}
