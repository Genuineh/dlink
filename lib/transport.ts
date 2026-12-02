import { splitEndpoint } from './endpoint.ts';
import type { ScreenProfile } from './model.ts';

const tunnels = new Map<string, Promise<string>>();

export function isTauri(): boolean {
  return typeof window !== 'undefined' && Boolean((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `screen-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  return '未知错误';
}

async function openTunnel(profile: ScreenProfile): Promise<string> {
  const { host, port, path } = splitEndpoint(profile.url);
  const { invoke } = await import('@tauri-apps/api/core');
  const url = await invoke<string>('open_secure_link', {
    host,
    port,
    path,
    fingerprint: profile.fingerprint,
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
export async function localWsUrl(profile: ScreenProfile): Promise<string> {
  if (!isTauri()) return profile.url;
  const key = `${profile.url}|${profile.fingerprint}`;
  let pending = tunnels.get(key);
  if (!pending) {
    pending = openTunnel(profile);
    tunnels.set(key, pending);
    pending.catch(() => tunnels.delete(key));
  }
  return pending;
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
