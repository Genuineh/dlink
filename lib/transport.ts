import { splitEndpoint } from './endpoint.ts';
import type { MachineProfile } from './model.ts';

const tunnels = new Map<string, Promise<string>>();

export interface GatewayScreenInfo {
  name: string;
  path: string;
}

export interface GatewayInfo {
  fingerprint: string;
  name: string;
  screens: GatewayScreenInfo[];
}

export interface SecureTarget {
  url: string;
  fingerprint: string;
  username?: string;
  password?: string;
}

export function isTauri(): boolean {
  return typeof window !== 'undefined' && Boolean((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `machine-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return '未知错误';
}

async function openTunnel(target: SecureTarget): Promise<string> {
  const { host, port, path } = splitEndpoint(target.url);
  const { invoke } = await import('@tauri-apps/api/core');
  const url = await invoke<string>('open_secure_link', {
    host,
    port,
    path,
    fingerprint: target.fingerprint,
    username: target.username ?? null,
    password: target.password ?? null,
  });
  if (!url.startsWith('ws://127.0.0.1:') || !url.endsWith(path)) {
    throw new Error('本地安全隧道返回了异常地址。');
  }
  return url;
}

/**
 * Tauri builds use a pinned native tunnel. Browser development talks to the
 * gateway directly, which requires the user to trust the gateway certificate.
 */
export async function localWsUrl(target: SecureTarget): Promise<string> {
  if (!isTauri()) return target.url;
  const key = `${target.url}|${target.fingerprint}|${target.username ?? ''}|${target.password ?? ''}`;
  let pending = tunnels.get(key);
  if (!pending) {
    pending = openTunnel(target);
    tunnels.set(key, pending);
    pending.catch(() => tunnels.delete(key));
  }
  return pending;
}

export async function discoverGateway(
  host: string,
  port: number,
  fingerprint?: string,
): Promise<GatewayInfo> {
  if (!isTauri()) {
    throw new Error('简单连接需要在 DLink 应用中使用；浏览器预览请使用导入配对。');
  }
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<GatewayInfo>('discover_gateway', {
    host,
    port,
    fingerprint: fingerprint ?? null,
  });
}

export async function verifyGatewayAccess(
  machine: Pick<MachineProfile, 'host' | 'port' | 'fingerprint' | 'username'>,
  password: string,
): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('verify_gateway_access', {
    host: machine.host,
    port: machine.port,
    username: machine.username,
    password,
    fingerprint: machine.fingerprint,
  });
}

export async function setAppFullscreen(fullscreen: boolean): Promise<boolean> {
  if (isTauri()) {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    const window = getCurrentWindow();
    await window.setFullscreen(fullscreen);
    return fullscreen;
  }
  if (fullscreen) {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    }
    return Boolean(document.fullscreenElement);
  }
  if (document.fullscreenElement && document.exitFullscreen) {
    await document.exitFullscreen();
  }
  return false;
}
