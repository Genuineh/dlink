export interface EndpointParts {
  url: string;
  host: string;
  port: number;
  path: string;
}

export interface PairingScreen {
  name: string;
  path: string;
  vncUsername?: string;
}

export interface Pairing {
  v: 1;
  name: string;
  host: string;
  port: number;
  fingerprint: string;
  screens: PairingScreen[];
}

const HEX_256 = /^[0-9a-f]{64}$/;
const TOKEN_PATH = /^\/[A-Za-z0-9_-]{8,128}$/;

/** Accepts `sha256:AA:BB`, `SHA256 Fingerprint=AA:BB` and plain hex. */
export function normalizeFingerprint(value: string): string {
  let text = String(value ?? '').trim();
  text = text.replace(/^sha-?256\s*/i, '');
  text = text.replace(/^fingerprint\s*[:=]\s*/i, '');
  text = text.replace(/[^0-9a-f]/gi, '').toLowerCase();
  if (!HEX_256.test(text)) {
    throw new Error('证书指纹必须是 SHA-256 的 64 位十六进制值。');
  }
  return text;
}

export function formatFingerprint(fingerprint: string): string {
  const normalized = normalizeFingerprint(fingerprint);
  return normalized.match(/.{1,4}/g)?.join(' ') ?? normalized;
}

export function splitEndpoint(value: string): EndpointParts {
  let url: URL;
  try {
    url = new URL(String(value ?? '').trim());
  } catch {
    throw new Error('请输入有效的 wss:// 加密地址。');
  }
  if (url.protocol !== 'wss:') {
    throw new Error('地址必须以 wss:// 开头；明文 ws:// 不被允许。');
  }
  if (url.username || url.password || url.hash || url.search) {
    throw new Error('地址中不能包含用户名、密码、查询参数或片段。');
  }
  if (!url.hostname) {
    throw new Error('地址缺少主机名。');
  }
  if (url.pathname === '/' || !url.pathname) {
    throw new Error('地址缺少网关配对路径。');
  }
  const port = url.port ? Number(url.port) : 443;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('地址端口无效。');
  }
  return {
    url: url.href,
    host: url.hostname.replace(/^\[|\]$/g, ''),
    port,
    path: url.pathname,
  };
}

export function normalizeHost(value: unknown): string {
  const host = String(value ?? '').trim().replace(/^\[|\]$/g, '');
  if (!host || host.length > 253) {
    throw new Error('配对信息缺少有效主机名。');
  }
  if (/[\s/\\?#@]/.test(host) || host.includes('://')) {
    throw new Error('主机名不能包含协议、路径或空格。');
  }
  return host;
}

export function hostForUrl(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

function optionalString(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  return text ? text.slice(0, max) : undefined;
}

/**
 * Parses the JSON document written by `gateway/setup.mjs`.
 * Secret tokens stay in the returned paths and are never logged by the app.
 */
export function parsePairing(text: string): Pairing {
  if (String(text ?? '').length > 64_000) {
    throw new Error('配对信息过大。');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(String(text ?? '').trim());
  } catch {
    throw new Error('配对信息不是有效的 JSON。请粘贴 gateway/.state/pairing.json 的全部内容。');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('配对信息必须是一个 JSON 对象。');
  }
  const doc = raw as Record<string, unknown>;
  if (doc.v !== 1) {
    throw new Error('不支持的配对信息版本。');
  }
  const host = normalizeHost(doc.host);
  const port = Number(doc.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('配对信息中的网关端口无效。');
  }
  const fingerprint = normalizeFingerprint(String(doc.fingerprint ?? ''));
  const name = optionalString(doc.name, 48) ?? 'DLink';
  if (!Array.isArray(doc.screens) || doc.screens.length === 0) {
    throw new Error('配对信息中没有画面。');
  }
  if (doc.screens.length > 16) {
    throw new Error('单次配对最多支持 16 个画面。');
  }
  const seen = new Set<string>();
  const screens: PairingScreen[] = doc.screens.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`第 ${index + 1} 个画面格式错误。`);
    }
    const screen = item as Record<string, unknown>;
    const path = String(screen.path ?? '').trim();
    if (!TOKEN_PATH.test(path)) {
      throw new Error(`第 ${index + 1} 个画面的路径无效。`);
    }
    if (seen.has(path)) {
      throw new Error('配对信息包含重复的画面路径。');
    }
    seen.add(path);
    return {
      name: optionalString(screen.name, 48) ?? `画面 ${index + 1}`,
      path,
      ...(optionalString(screen.vncUsername, 64)
        ? { vncUsername: optionalString(screen.vncUsername, 64) }
        : {}),
    };
  });
  return { v: 1, name, host, port, fingerprint, screens };
}

export interface NewScreen {
  name: string;
  url: string;
  fingerprint: string;
  gatewayName: string;
  vncUsername?: string;
}

export function pairingScreens(pairing: Pairing): NewScreen[] {
  return pairing.screens.map((screen) => ({
    name: screen.name,
    url: `wss://${hostForUrl(pairing.host)}:${pairing.port}${screen.path}`,
    fingerprint: pairing.fingerprint,
    gatewayName: pairing.name,
    ...(screen.vncUsername ? { vncUsername: screen.vncUsername } : {}),
  }));
}
