'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type RFB from '@novnc/novnc';
import { KEYS, MOD_KEY_IDS, chordStrokes, localModMapping, textKeys } from '../lib/keys';
import { QUALITY_PRESETS, type RuntimeScreen, type Settings } from '../lib/model';
import { clearCredentials, getCredentials, setCredentials } from '../lib/session';
import { delay, errorMessage, localWsUrl } from '../lib/transport';
import { anchoredViewport, clampZoom, MIN_ZOOM } from '../lib/zoom';
import { Icon } from './Icon';

export type PaneStatus = 'connecting' | 'connected' | 'auth' | 'disconnected' | 'error';

export interface PaneHandle {
  sendKey(keysym: number, code: string, down: boolean): void;
  typeText(text: string): Promise<void>;
  pasteText(text: string, terminal?: boolean): Promise<void>;
  pressEnter(): void;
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
  /** False until this screen may open its RFB session (startup staggering). */
  available: boolean;
  zoom: number;
  onFocus: (id: string) => void;
  onSurfaceTap: () => void;
  onZoomChange: (zoom: number) => void;
  onStatus: (id: string, status: PaneStatus) => void;
  register: (id: string, handle: PaneHandle | null) => void;
}

interface RfbDisplay {
  width: number;
  height: number;
  scale: number;
  viewportChangeSize(width: number, height: number): void;
  viewportChangePos(deltaX: number, deltaY: number): void;
  absX(x: number): number;
  absY(y: number): number;
}

// noVNC 1.7 has no public arbitrary zoom API; Display is the internal
// implementation behind RFB and is pinned by package.json.
function displayOf(rfb: RFB | null): RfbDisplay | null {
  return (rfb as unknown as { _display?: RfbDisplay } | null)?._display ?? null;
}

interface TouchGesture {
  type: 'pending' | 'pan' | 'pinch';
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  startTime: number;
  startZoom: number;
  startDistance: number;
  startSourceX: number;
  startSourceY: number;
}

const STATUS_TEXT: Record<PaneStatus, string> = {
  connecting: '连接中',
  connected: '已连接',
  auth: '需要密码',
  disconnected: '已断开',
  error: '连接失败',
};

function isCanvasTarget(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('canvas'));
}

export function Pane({
  screen,
  gateway,
  settings,
  focused,
  available,
  zoom,
  onFocus,
  onSurfaceTap,
  onZoomChange,
  onStatus,
  register,
}: PaneProps) {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const surfaceDownRef = useRef(false);
  const rfbRef = useRef<RFB | null>(null);
  const clipboardRef = useRef('');
  const retryRef = useRef(0);
  const statusRef = useRef<PaneStatus>('connecting');
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const appliedZoomRef = useRef(1);
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;
  const callbacks = useRef({ onFocus, onStatus, register });
  callbacks.current = { onFocus, onStatus, register };

  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<PaneStatus>('connecting');
  const [error, setError] = useState('');
  const [needsAuth, setNeedsAuth] = useState(false);
  const [username, setUsername] = useState(screen.vncUsername ?? '');
  const [password, setPassword] = useState('');
  const [desktopName, setDesktopName] = useState('');

  // Staggering is a one-way gate: once this screen may start, it keeps its
  // session even after it stops being the active tab.
  const startedRef = useRef(false);
  if (available) startedRef.current = true;
  const started = startedRef.current;

  statusRef.current = status;

  const applyZoom = useCallback(
    (nextZoom: number, focalX?: number, focalY?: number, sourceX?: number, sourceY?: number) => {
      const rfb = rfbRef.current;
      const surface = surfaceRef.current;
      const display = displayOf(rfb);
      if (!rfb || !surface || !display || statusRef.current !== 'connected') return;

      const surfaceWidth = surface.clientWidth;
      const surfaceHeight = surface.clientHeight;
      if (surfaceWidth < 2 || surfaceHeight < 2 || display.width < 2 || display.height < 2) return;

      const z = clampZoom(nextZoom);
      if (z <= MIN_ZOOM + 0.01) {
        if (settingsRef.current.scaleMode === 'fit') {
          if (!rfb.scaleViewport) rfb.scaleViewport = true;
          if (rfb.clipViewport) rfb.clipViewport = false;
        } else {
          if (rfb.scaleViewport) rfb.scaleViewport = false;
          if (!rfb.clipViewport) rfb.clipViewport = true;
          display.scale = 1;
          display.viewportChangeSize(surfaceWidth, surfaceHeight);
          display.viewportChangePos(-display.absX(0), -display.absY(0));
        }
        zoomRef.current = 1;
        appliedZoomRef.current = 1;
        return;
      }

      const canvas = surface.querySelector('canvas');
      const canvasRect = canvas?.getBoundingClientRect();
      const surfaceRect = surface.getBoundingClientRect();
      const fx = focalX ?? surfaceWidth / 2;
      const fy = focalY ?? surfaceHeight / 2;
      let sx = sourceX;
      let sy = sourceY;
      if (sx === undefined || sy === undefined) {
        const offsetX = canvasRect ? canvasRect.left - surfaceRect.left : 0;
        const offsetY = canvasRect ? canvasRect.top - surfaceRect.top : 0;
        sx = display.absX(fx - offsetX);
        sy = display.absY(fy - offsetY);
      }

      const next = anchoredViewport(
        sx,
        sy,
        fx,
        fy,
        z,
        surfaceWidth,
        surfaceHeight,
        display.width,
        display.height,
      );
      if (rfb.scaleViewport) rfb.scaleViewport = false;
      if (!rfb.clipViewport) rfb.clipViewport = true;
      display.viewportChangeSize(next.w, next.h);
      display.scale = z;
      display.viewportChangePos(next.x - display.absX(0), next.y - display.absY(0));
      zoomRef.current = z;
      appliedZoomRef.current = z;
    },
    [],
  );
  const applyZoomRef = useRef(applyZoom);
  applyZoomRef.current = applyZoom;

  useEffect(() => {
    callbacks.current.onStatus(screen.id, status);
  }, [screen.id, status]);

  useEffect(() => {
    const container = surfaceRef.current;
    if (!container) return;
    // Startup staggering: the visible screen connects first so its first frame
    // does not share Wi-Fi with the background screens' keyframes.
    if (!started) return;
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
          if (zoomRef.current > MIN_ZOOM + 0.01) {
            requestAnimationFrame(() => applyZoomRef.current(zoomRef.current));
          }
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
            // Keysym events share one socket, so ordering is preserved without
            // per-character delays; yield only to keep the UI responsive.
            const keysyms = textKeys(text);
            for (let index = 0; index < keysyms.length; index += 1) {
              if (!rfbRef.current || statusRef.current !== 'connected') return;
              const keysym = keysyms[index];
              rfbRef.current.sendKey(keysym, '', true);
              rfbRef.current.sendKey(keysym, '', false);
              if (index > 0 && index % 48 === 0) await delay(0);
            }
          },
          async pasteText(text, terminal = false) {
            const connection = rfbRef.current;
            if (!connection || statusRef.current !== 'connected') return;
            connection.clipboardPasteFrom(text);
            await delay(90);
            const keys = terminal
              ? [KEYS.ControlLeft, KEYS.ShiftLeft, KEYS.KeyV]
              : [KEYS.ControlLeft, KEYS.KeyV];
            const plan = chordStrokes(keys);
            for (const stroke of plan.down) rfbRef.current?.sendKey(stroke.keysym, stroke.code, true);
            for (const stroke of plan.up) rfbRef.current?.sendKey(stroke.keysym, stroke.code, false);
          },
          pressEnter() {
            const connection = rfbRef.current;
            if (!connection || statusRef.current !== 'connected') return;
            connection.sendKey(KEYS.Enter.keysym, KEYS.Enter.code, true);
            connection.sendKey(KEYS.Enter.keysym, KEYS.Enter.code, false);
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
  }, [attempt, started, screen.id, screen.url, screen.fingerprint, screen.vncUsername, gateway?.username, gateway?.password]);

  useEffect(() => {
    const rfb = rfbRef.current;
    if (!rfb) return;
    const quality = QUALITY_PRESETS[settings.quality];
    rfb.qualityLevel = quality.qualityLevel;
    rfb.compressionLevel = quality.compressionLevel;
  }, [settings.quality]);

  useEffect(() => {
    if (zoomRef.current > MIN_ZOOM + 0.01) return;
    const rfb = rfbRef.current;
    if (!rfb) return;
    rfb.scaleViewport = settings.scaleMode === 'fit';
    rfb.clipViewport = settings.scaleMode === 'actual';
  }, [settings.scaleMode]);

  useEffect(() => {
    if (Math.abs(zoom - appliedZoomRef.current) < 0.01) return;
    applyZoom(zoom);
  }, [applyZoom, zoom]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const observer = new ResizeObserver(() => {
      if (zoomRef.current <= MIN_ZOOM + 0.01) return;
      // Run after noVNC's own resize rAF so the custom viewport wins.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        applyZoomRef.current(zoomRef.current);
      }));
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const rfb = rfbRef.current;
    if (rfb) rfb.showDotCursor = settings.dotCursor;
  }, [settings.dotCursor]);

  useEffect(() => {
    const surface = surfaceRef.current;
    const mapping = localModMapping(settings.localMod);
    if (!surface || !mapping || !focused) return;
    const modKey = KEYS[MOD_KEY_IDS[settings.modKey]];
    if (!modKey) return;
    let held = false;

    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      return (
        target.isContentEditable ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      );
    };

    // Only remap while the remote canvas owns focus; DLink's own controls and
    // fields must keep their normal keyboard behavior.
    const remoteHasFocus = () => {
      const active = document.activeElement;
      return active instanceof Element && surface.contains(active) && Boolean(active.closest('canvas'));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== mapping.code) return;
      if (isEditable(event.target) || !remoteHasFocus()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat || held) return;
      held = true;
      rfbRef.current?.sendKey(modKey.keysym, modKey.code, true);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== mapping.code) return;
      if (!held) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      held = false;
      rfbRef.current?.sendKey(modKey.keysym, modKey.code, false);
    };

    const onBlur = () => {
      if (!held) return;
      held = false;
      rfbRef.current?.sendKey(modKey.keysym, modKey.code, false);
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onBlur);
    return () => {
      onBlur();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [focused, settings.localMod, settings.modKey]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    let gesture: TouchGesture | null = null;
    let surfaceRect = surface.getBoundingClientRect();

    const startPinch = (touches: TouchList) => {
      const a = touches[0];
      const b = touches[1];
      const display = displayOf(rfbRef.current);
      const canvas = surface.querySelector('canvas');
      if (!a || !b || !display || !canvas) return;
      const canvasRect = canvas.getBoundingClientRect();
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      gesture = {
        type: 'pinch',
        startX: midX,
        startY: midY,
        lastX: midX,
        lastY: midY,
        startTime: Date.now(),
        startZoom: zoomRef.current,
        startDistance: Math.max(1, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY)),
        startSourceX: display.absX(midX - canvasRect.left),
        startSourceY: display.absY(midY - canvasRect.top),
      };
    };

    const clickRemote = (clientX: number, clientY: number) => {
      const canvas = surface.querySelector('canvas');
      if (!canvas) return;
      const options = { bubbles: true, cancelable: true, clientX, clientY, button: 0, view: window };
      canvas.dispatchEvent(new MouseEvent('mousedown', { ...options, buttons: 1 }));
      // noVNC captures the mouse on mousedown. Release through its proxy so
      // the full-screen capture element does not swallow later touches.
      const capture = document.getElementById('noVNC_mouse_capture_elem');
      if (capture && capture.style.display !== 'none') {
        capture.dispatchEvent(new MouseEvent('mouseup', { ...options, buttons: 0 }));
      } else {
        canvas.dispatchEvent(new MouseEvent('mouseup', { ...options, buttons: 0 }));
      }
    };

    const onTouchStart = (event: TouchEvent) => {
      if (zoomRef.current <= MIN_ZOOM + 0.01 || !rfbRef.current) return;
      if (event.touches.length >= 2) {
        event.preventDefault();
        event.stopPropagation();
        surfaceRect = surface.getBoundingClientRect();
        startPinch(event.touches);
        return;
      }
      if (event.touches.length === 1) {
        const touch = event.touches[0];
        gesture = {
          type: 'pending',
          startX: touch.clientX,
          startY: touch.clientY,
          lastX: touch.clientX,
          lastY: touch.clientY,
          startTime: Date.now(),
          startZoom: zoomRef.current,
          startDistance: 0,
          startSourceX: 0,
          startSourceY: 0,
        };
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const onTouchMove = (event: TouchEvent) => {
      if (!gesture) return;
      if (zoomRef.current <= MIN_ZOOM + 0.01) {
        gesture = null;
        return;
      }
      event.preventDefault();
      event.stopPropagation();

      if (event.touches.length >= 2) {
        if (gesture.type !== 'pinch') startPinch(event.touches);
        const active = gesture;
        if (!active || active.type !== 'pinch') return;
        const a = event.touches[0];
        const b = event.touches[1];
        if (!a || !b) return;
        const distance = Math.max(1, Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY));
        const nextZoom = clampZoom((active.startZoom * distance) / active.startDistance);
        const midX = (a.clientX + b.clientX) / 2;
        const midY = (a.clientY + b.clientY) / 2;
        applyZoom(
          nextZoom,
          midX - surfaceRect.left,
          midY - surfaceRect.top,
          active.startSourceX,
          active.startSourceY,
        );
        onZoomChangeRef.current(nextZoom);
        return;
      }

      const touch = event.touches[0];
      if (!touch) return;
      if (gesture.type === 'pinch') {
        gesture = null;
        return;
      }
      if (gesture.type === 'pending') {
        if (Math.hypot(touch.clientX - gesture.startX, touch.clientY - gesture.startY) < 8) return;
        gesture.type = 'pan';
        gesture.lastX = touch.clientX;
        gesture.lastY = touch.clientY;
        return;
      }
      const dx = touch.clientX - gesture.lastX;
      const dy = touch.clientY - gesture.lastY;
      gesture.lastX = touch.clientX;
      gesture.lastY = touch.clientY;
      const display = displayOf(rfbRef.current);
      if (display) display.viewportChangePos(-dx / zoomRef.current, -dy / zoomRef.current);
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!gesture) return;
      event.preventDefault();
      event.stopPropagation();
      const active = gesture;
      if (active.type === 'pending') {
        const touch = event.changedTouches[0];
        if (touch) {
          const moved = Math.hypot(touch.clientX - active.startX, touch.clientY - active.startY);
          if (moved < 8 && Date.now() - active.startTime < 500) {
            clickRemote(touch.clientX, touch.clientY);
          }
        }
      }
      if (event.touches.length === 0) gesture = null;
    };

    const onTouchCancel = (event: TouchEvent) => {
      if (!gesture) return;
      event.preventDefault();
      event.stopPropagation();
      gesture = null;
    };

    surface.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
    surface.addEventListener('touchmove', onTouchMove, { capture: true, passive: false });
    surface.addEventListener('touchend', onTouchEnd, { capture: true, passive: false });
    surface.addEventListener('touchcancel', onTouchCancel, { capture: true, passive: false });
    return () => {
      surface.removeEventListener('touchstart', onTouchStart, { capture: true });
      surface.removeEventListener('touchmove', onTouchMove, { capture: true });
      surface.removeEventListener('touchend', onTouchEnd, { capture: true });
      surface.removeEventListener('touchcancel', onTouchCancel, { capture: true });
    };
  }, [applyZoom]);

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
        onPointerDown={(event) => {
          surfaceDownRef.current = !isCanvasTarget(event.target);
          focusPane();
        }}
        onClick={(event) => {
          // Taps that start and end on the letterboxed background switch
          // screens; taps on the remote canvas still go to noVNC. noVNC wraps
          // the canvas in a full-size scroll container, so check for the
          // canvas rather than the event target.
          if (
            zoomRef.current <= MIN_ZOOM + 0.01 &&
            surfaceDownRef.current &&
            !isCanvasTarget(event.target)
          ) {
            onSurfaceTap();
          }
          surfaceDownRef.current = false;
        }}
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
