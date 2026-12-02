'use client';

import { useEffect, useRef, useState } from 'react';
import type RFB from '@novnc/novnc';
import { KEYS, chordStrokes, textKeys } from '../lib/keys';
import { QUALITY_PRESETS, type RuntimeScreen, type Settings } from '../lib/model';
import { clearCredentials, getCredentials, setCredentials } from '../lib/session';
import { delay, errorMessage, localWsUrl } from '../lib/transport';
import { Icon } from './Icon';

export type PaneStatus = 'connecting' | 'connected' | 'auth' | 'disconnected' | 'error';

export interface PaneHandle {
  sendKey(keysym: number, code: string, down: boolean): void;
  typeText(text: string): Promise<void>;
  pasteText(text: string, terminal?: boolean): Promise<void>;
  setClipboard(text: string): void;
  focus(): void;
  reconnect(): void;
  remoteClipboard(): string;
  isConnected(): boolean;
}

interface PaneProps {
  screen: RuntimeScreen;
  gateway?: { username: string; password: string };
  settings: Settings;
  focused: boolean;
  onFocus: (id: string) => void;
  onStatus: (id: string, status: PaneStatus) => void;
  register: (id: string, handle: PaneHandle | null) => void;
}

const STATUS_TEXT: Record<PaneStatus, string> = {
  connecting: '连接中',
  connected: '已连接',
  auth: '需要密码',
  disconnected: '已断开',
  error: '连接失败',
};

export function Pane({ screen, gateway, settings, focused, onFocus, onStatus, register }: PaneProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const rfbRef = useRef<RFB | null>(null);
  const clipboardRef = useRef('');
  const retryRef = useRef(0);
  const statusRef = useRef<PaneStatus>('connecting');
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const callbacks = useRef({ onFocus, onStatus, register });
  callbacks.current = { onFocus, onStatus, register };

  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<PaneStatus>('connecting');
  const [error, setError] = useState('');
  const [needsAuth, setNeedsAuth] = useState(false);
  const [username, setUsername] = useState(screen.vncUsername ?? '');
  const [password, setPassword] = useState('');
  const [desktopName, setDesktopName] = useState('');

  statusRef.current = status;

  useEffect(() => {
    callbacks.current.onStatus(screen.id, status);
  }, [screen.id, status]);

  useEffect(() => {
    const container = surfaceRef.current;
    if (!container) return;
    let cancelled = false;
    let rfb: RFB | null = null;
    let retryTimer = 0;

    setStatus('connecting');
    setError('');

    const connect = async () => {
      try {
        const url = await localWsUrl({
          url: screen.url,
          fingerprint: screen.fingerprint,
          username: gateway?.username,
          password: gateway?.password,
        });
        if (cancelled) return;
        const { default: RFBClass } = await import('@novnc/novnc');
        if (cancelled) return;

        const stored = getCredentials(screen.id);
        const options: {
          shared: boolean;
          credentials?: { username?: string; password: string };
        } = { shared: true };
        if (stored) options.credentials = stored;

        rfb = new RFBClass(container, url, options);
        rfbRef.current = rfb;
        const quality = QUALITY_PRESETS[settingsRef.current.quality];
        rfb.background = '#000000';
        rfb.scaleViewport = settingsRef.current.scaleMode === 'fit';
        rfb.clipViewport = settingsRef.current.scaleMode === 'actual';
        rfb.resizeSession = false;
        rfb.qualityLevel = quality.qualityLevel;
        rfb.compressionLevel = quality.compressionLevel;
        rfb.showDotCursor = settingsRef.current.dotCursor;

        rfb.addEventListener('connect', () => {
          if (cancelled) return;
          retryRef.current = 0;
          setDesktopName('');
          setNeedsAuth(false);
          setStatus('connected');
          setError('');
          queueMicrotask(() => rfb?.focus({ preventScroll: true }));
        });
        rfb.addEventListener('disconnect', (event) => {
          if (cancelled) return;
          const clean = Boolean(event.detail?.clean);
          setStatus('disconnected');
          setError(clean ? '连接已结束。' : '与网关的连接已中断。');
          if (!clean && retryRef.current < 1) {
            retryRef.current += 1;
            retryTimer = window.setTimeout(() => {
              if (!cancelled) setAttempt((value) => value + 1);
            }, 1400);
          }
        });
        rfb.addEventListener('credentialsrequired', () => {
          if (cancelled) return;
          setNeedsAuth(true);
          setStatus('auth');
        });
        rfb.addEventListener('securityfailure', (event) => {
          if (cancelled) return;
          clearCredentials(screen.id);
          setNeedsAuth(false);
          setPassword('');
          setStatus('error');
          setError(`认证失败：${event.detail?.reason || '请检查 VNC 密码'}`);
        });
        rfb.addEventListener('desktopname', (event) => {
          if (!cancelled) setDesktopName(event.detail?.name || '');
        });
        rfb.addEventListener('clipboard', (event) => {
          if (!cancelled) clipboardRef.current = event.detail?.text || '';
        });

        const handle: PaneHandle = {
          sendKey(keysym, code, down) {
            rfbRef.current?.sendKey(keysym, code, down);
          },
          async typeText(text) {
            const connection = rfbRef.current;
            if (!connection || statusRef.current !== 'connected') return;
            for (const keysym of textKeys(text)) {
              if (!rfbRef.current || statusRef.current !== 'connected') break;
              rfbRef.current.sendKey(keysym, '', true);
              rfbRef.current.sendKey(keysym, '', false);
              await delay(6);
            }
          },
          async pasteText(text, terminal = false) {
            const connection = rfbRef.current;
            if (!connection || statusRef.current !== 'connected') return;
            connection.clipboardPasteFrom(text);
            await delay(140);
            const keys = terminal
              ? [KEYS.ControlLeft, KEYS.ShiftLeft, KEYS.KeyV]
              : [KEYS.ControlLeft, KEYS.KeyV];
            const plan = chordStrokes(keys);
            for (const stroke of plan.down) rfbRef.current?.sendKey(stroke.keysym, stroke.code, true);
            for (const stroke of plan.up) rfbRef.current?.sendKey(stroke.keysym, stroke.code, false);
          },
          setClipboard(text) {
            if (statusRef.current === 'connected') rfbRef.current?.clipboardPasteFrom(text);
          },
          focus() {
            rfbRef.current?.focus({ preventScroll: true });
          },
          reconnect() {
            retryRef.current = 0;
            setAttempt((value) => value + 1);
          },
          remoteClipboard() {
            return clipboardRef.current;
          },
          isConnected() {
            return statusRef.current === 'connected';
          },
        };
        callbacks.current.register(screen.id, handle);
      } catch (cause) {
        if (cancelled) return;
        setStatus('error');
        setError(errorMessage(cause));
      }
    };

    void connect();

    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
      callbacks.current.register(screen.id, null);
      const connection = rfb;
      rfb = null;
      rfbRef.current = null;
      if (connection) {
        try {
          connection.disconnect();
        } catch {
          // already closed
        }
      }
      if (container) container.replaceChildren();
    };
  }, [attempt, screen.id, screen.url, screen.fingerprint, screen.vncUsername, gateway?.username, gateway?.password]);

  useEffect(() => {
    const rfb = rfbRef.current;
    if (!rfb) return;
    const quality = QUALITY_PRESETS[settings.quality];
    rfb.qualityLevel = quality.qualityLevel;
    rfb.compressionLevel = quality.compressionLevel;
  }, [settings.quality]);

  useEffect(() => {
    const rfb = rfbRef.current;
    if (!rfb) return;
    rfb.scaleViewport = settings.scaleMode === 'fit';
    rfb.clipViewport = settings.scaleMode === 'actual';
  }, [settings.scaleMode]);

  useEffect(() => {
    const rfb = rfbRef.current;
    if (rfb) rfb.showDotCursor = settings.dotCursor;
  }, [settings.dotCursor]);

  const focusPane = () => {
    callbacks.current.onFocus(screen.id);
    rfbRef.current?.focus({ preventScroll: true });
  };

  const submitCredentials = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanUsername = username.trim();
    setCredentials(screen.id, { ...(cleanUsername ? { username: cleanUsername } : {}), password });
    setNeedsAuth(false);
    setStatus('connecting');
    setError('');
    rfbRef.current?.sendCredentials({
      ...(cleanUsername ? { username: cleanUsername } : {}),
      password,
    });
  };

  return (
    <section className={`pane${focused ? ' is-focused' : ''}`} aria-label={screen.name}>
      <div
        ref={surfaceRef}
        className={`pane-surface ${settings.scaleMode === 'actual' ? 'is-actual' : 'is-fit'}`}
        onPointerDown={focusPane}
      />
      <div className="pane-label">
        <span className={`status-dot status-${status}`} />
        <span className="pane-name">{screen.name}</span>
        <span className="pane-state">{STATUS_TEXT[status]}</span>
        {focused ? <span className="focus-flag">键盘目标</span> : null}
      </div>
      {desktopName && status === 'connected' ? <div className="pane-desktop">{desktopName}</div> : null}

      {status === 'connecting' ? (
        <div className="pane-overlay pane-overlay-soft">
          <div className="pane-spinner" />
          <p>正在建立加密链路…</p>
          <span>证书固定校验 · TLS</span>
        </div>
      ) : null}

      {status === 'auth' && needsAuth ? (
        <form className="pane-overlay pane-auth" onSubmit={submitCredentials}>
          <div className="auth-badge">
            <Icon name="lock" size={15} /> VNC 认证
          </div>
          <h3>{screen.name}</h3>
          <p>密码仅保存在本次应用会话内存中。</p>
          <label>
            用户名（可选）
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              spellCheck={false}
            />
          </label>
          <label>
            VNC 密码
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
            />
          </label>
          <button className="button button-primary button-small" type="submit">
            连接
          </button>
        </form>
      ) : null}

      {status === 'error' || status === 'disconnected' ? (
        <div className="pane-overlay pane-overlay-soft">
          <div className="pane-error-mark">
            <Icon name={status === 'error' ? 'wifi-off' : 'link'} size={20} />
          </div>
          <p>{error || '连接已断开。'}</p>
          <button
            className="button button-secondary button-small"
            type="button"
            onClick={() => {
              retryRef.current = 0;
              setAttempt((value) => value + 1);
            }}
          >
            重新连接
          </button>
        </div>
      ) : null}
    </section>
  );
}
