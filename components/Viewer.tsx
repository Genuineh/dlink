'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useWakeLock } from '../lib/hooks';
import { LOCAL_MOD_LABELS, MOD_LABELS, IME_TOGGLE, chordStrokes, resolveKeys, shortcutLabel, type Shortcut } from '../lib/keys';
import { stepScreenIndex, type MachineProfile, type RuntimeScreen, type Settings } from '../lib/model';
import { inputChunks } from '../lib/textInput';
import { setAppFullscreen } from '../lib/transport';
import { ClipboardSheet } from './ClipboardSheet';
import { Icon, LogoMark } from './Icon';
import { Pane, type PaneHandle, type PaneStatus } from './Pane';
import { ShortcutBar } from './ShortcutBar';
import { ShortcutSheet } from './ShortcutSheet';
import { QuickInput } from './QuickInput';
import { TextSheet } from './TextSheet';
import { VirtualKeyboard } from './VirtualKeyboard';

const STATUS_LABEL: Record<PaneStatus, string> = {
  connecting: '连接中',
  connected: '已连接',
  auth: '等待密码',
  disconnected: '已断开',
  error: '失败',
};

export function Viewer({
  machine,
  screens,
  gateway,
  settings,
  onSettingsChange,
  onSettingsOpen,
  onShortcutsOpen,
  onExit,
  notify,
}: {
  machine: MachineProfile;
  screens: RuntimeScreen[];
  gateway?: { username: string; password: string };
  settings: Settings;
  onSettingsChange: (settings: Settings) => void;
  onSettingsOpen: () => void;
  onShortcutsOpen: () => void;
  onExit: () => void;
  notify: (message: string) => void;
}) {
  const panes = useRef(new Map<string, PaneHandle>());
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [statuses, setStatuses] = useState<Record<string, PaneStatus>>({});
  const [keyboardOpen, setKeyboardOpen] = useState(() => {
    if (!settings.keyboardAutoShow) return false;
    return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  });
  const [shortcutSheet, setShortcutSheet] = useState(false);
  const [textSheet, setTextSheet] = useState(false);
  const [quickInput, setQuickInput] = useState(false);
  const [clipboardSheet, setClipboardSheet] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [remoteClipboard, setRemoteClipboard] = useState('');
  /** Background screens start once the visible one has its first frame. */
  const [connectAll, setConnectAll] = useState(false);
  const active = screens[Math.min(activeIndex, Math.max(0, screens.length - 1))];

  useWakeLock(true);

  useEffect(() => {
    document.body.classList.add('is-viewing');
    return () => document.body.classList.remove('is-viewing');
  }, []);

  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);

  useEffect(() => {
    if (activeIndex >= screens.length) setActiveIndex(Math.max(0, screens.length - 1));
  }, [activeIndex, screens.length]);

  // Hold background screens back until the visible one is connected, with a
  // timeout so a slow or failing screen never blocks the rest.
  useEffect(() => {
    if (connectAll) return;
    const timer = window.setTimeout(() => setConnectAll(true), 1500);
    return () => window.clearTimeout(timer);
  }, [connectAll]);

  useEffect(() => {
    if (active && statuses[active.id] === 'connected') setConnectAll(true);
  }, [active, statuses]);

  useEffect(() => {
    if (!active) return;
    panes.current.get(active.id)?.focus();
  }, [active]);

  const register = useCallback((id: string, handle: PaneHandle | null) => {
    if (handle) panes.current.set(id, handle);
    else panes.current.delete(id);
  }, []);

  const onStatus = useCallback((id: string, status: PaneStatus) => {
    setStatuses((current) => (current[id] === status ? current : { ...current, [id]: status }));
  }, []);

  const switchScreen = useCallback(
    (delta: number) => setActiveIndex((current) => stepScreenIndex(current, screens.length, delta)),
    [screens.length],
  );

  const toggleZoom = () => {
    if (zoom > 1.01) {
      setZoom(1);
      notify('已恢复适应窗口。');
    } else {
      setZoom(2);
      notify('放大模式：单指拖动平移，双指捏合缩放，轻点发送点击。');
    }
  };

  const target = useCallback((): PaneHandle | null => {
    if (!active) return null;
    return panes.current.get(active.id) ?? null;
  }, [active]);

  const sendKey = useCallback(
    (keysym: number, code: string, down: boolean) => {
      target()?.sendKey(keysym, code, down);
    },
    [target],
  );

  const sendShortcut = useCallback(
    (shortcut: Shortcut) => {
      const handle = target();
      if (!handle) {
        notify('画面尚未连接。');
        return;
      }
      const keys = resolveKeys(shortcut.keys, settings.modKey);
      const plan = chordStrokes(keys);
      for (const stroke of plan.down) handle.sendKey(stroke.keysym, stroke.code, true);
      for (const stroke of plan.up) handle.sendKey(stroke.keysym, stroke.code, false);
      notify(`已发送 ${shortcutLabel(shortcut.keys)}`);
    },
    [notify, settings.modKey, target],
  );

  const typeText = async (text: string) => {
    const handle = target();
    if (!handle) {
      notify('画面尚未连接。');
      return;
    }
    await handle.typeText(text);
    notify('文本已发送。');
  };

  const pasteText = async (text: string, terminal: boolean) => {
    const handle = target();
    if (!handle) {
      notify('画面尚未连接。');
      return;
    }
    await handle.pasteText(text, terminal);
    notify('已写入剪贴板并发送粘贴。');
  };

  const setClipboard = (text: string) => {
    const handle = target();
    if (!handle) {
      notify('画面尚未连接。');
      return;
    }
    handle.setClipboard(text);
    notify('已写入远程剪贴板。');
  };

  const quickSend = async (
    text: string,
    options: { terminal: boolean; mode: 'paste' | 'type' },
  ) => {
    const handle = target();
    if (!handle) {
      notify('画面尚未连接。');
      return;
    }
    if (options.mode === 'type') {
      await handle.typeText(text);
      return;
    }
    // Paste keeps newlines intact, so multi-line text needs one paste per
    // line with a remote Enter in between.
    const { paste, enter } = inputChunks(text);
    if (!paste.length) {
      for (let index = 0; index < enter; index += 1) handle.pressEnter();
      return;
    }
    for (let index = 0; index < paste.length; index += 1) {
      await handle.pasteText(paste[index], options.terminal);
      if (index < paste.length - 1) handle.pressEnter();
    }
    for (let index = 0; index < enter - (paste.length - 1); index += 1) handle.pressEnter();
  };

  const quickEnter = () => target()?.pressEnter();

  const toggleFullscreen = async () => {
    try {
      const next = await setAppFullscreen(!fullscreen);
      setFullscreen(next);
    } catch {
      notify('当前环境不支持全屏。');
    }
  };

  const exit = async () => {
    if (fullscreen) await setAppFullscreen(false).catch(() => {});
    onExit();
  };

  const connectedCount = screens.filter((screen) => statuses[screen.id] === 'connected').length;
  const activeStatus = active ? statuses[active.id] : undefined;
  const quickShortcuts = useMemo(() => [IME_TOGGLE, ...settings.customShortcuts], [settings.customShortcuts]);

  const openClipboard = () => {
    setRemoteClipboard(active ? panes.current.get(active.id)?.remoteClipboard() ?? '' : '');
    setClipboardSheet(true);
  };

  return (
    <div className="viewer">
      <header className="viewer-bar">
        <div className="viewer-left">
          <button type="button" className="icon-button" onClick={() => void exit()} aria-label="返回">
            <Icon name="arrow-left" />
          </button>
          <div className="viewer-brand">
            <LogoMark size={30} />
            <div>
              <strong>{machine.name}</strong>
              <span>
                {machine.host}:{machine.port} · {connectedCount}/{screens.length} 已连接
              </span>
            </div>
          </div>
        </div>

        <div className="viewer-controls">
          <button
            type="button"
            className={`icon-button${keyboardOpen ? ' is-on' : ''}`}
            title="虚拟键盘"
            aria-pressed={keyboardOpen}
            onClick={() => setKeyboardOpen((value) => !value)}
          >
            <Icon name="keyboard" />
          </button>
          <button type="button" className="icon-button" title="快捷键" onClick={() => setShortcutSheet(true)}>
            <Icon name="command" />
          </button>
          <button
            type="button"
            className="icon-button"
            title="输入"
            onClick={() => {
              setKeyboardOpen(false);
              setQuickInput(true);
            }}
          >
            <Icon name="text" />
          </button>
          <button type="button" className="icon-button" title="剪贴板" onClick={openClipboard}>
            <Icon name="clipboard" />
          </button>
          <button type="button" className="icon-button keep-mobile" title="全屏" onClick={() => void toggleFullscreen()}>
            <Icon name={fullscreen ? 'minimize' : 'fullscreen'} />
          </button>
          <button type="button" className="icon-button keep-mobile" title="设置" onClick={onSettingsOpen}>
            <Icon name="settings" />
          </button>
        </div>
      </header>

      {screens.length > 1 ? (
        <div className="screen-tabs" role="tablist" aria-label="屏幕切换">
          {screens.map((screen, index) => {
            const status = statuses[screen.id] ?? 'connecting';
            return (
              <button
                key={screen.id}
                type="button"
                role="tab"
                aria-selected={index === activeIndex}
                className={`screen-tab${index === activeIndex ? ' is-active' : ''}`}
                onClick={() => setActiveIndex(index)}
              >
                <span className={`status-dot status-${status}`} />
                <span>{screen.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="viewer-status">
        <span className={`status-dot status-${activeStatus ?? 'connecting'}`} />
        <span>{MOD_LABELS[settings.modKey]} = niri Mod</span>
        {settings.localMod !== 'off' ? (
          <>
            <span className="dot-separator">·</span>
            <span>
              {LOCAL_MOD_LABELS[settings.localMod]} = 本地 Mod
            </span>
          </>
        ) : null}
        <span className="dot-separator">·</span>
        <span>{active?.name ?? '屏幕'}</span>
        {activeStatus && activeStatus !== 'connected' ? (
          <>
            <span className="dot-separator">·</span>
            <span>{STATUS_LABEL[activeStatus]}</span>
          </>
        ) : null}
      </div>

      <div className="screen-stage">
        {screens.map((screen, index) => (
          <div
            key={screen.id}
            className={`screen-slot${index === activeIndex ? ' is-active' : ''}`}
            aria-hidden={index !== activeIndex}
          >
            <Pane
              screen={screen}
              gateway={gateway}
              settings={settings}
              focused={index === activeIndex}
              available={connectAll || index === activeIndex}
              zoom={zoom}
              onFocus={() => setActiveIndex(index)}
              onSurfaceTap={() => switchScreen(1)}
              onZoomChange={setZoom}
              onStatus={onStatus}
              register={register}
            />
          </div>
        ))}

        {screens.length > 1 ? (
          <div className="screen-switcher" role="group" aria-label="屏幕切换">
            <button type="button" onClick={() => switchScreen(-1)} aria-label="上一块屏幕">
              ‹
            </button>
            <span>{active?.name ?? '屏幕'}</span>
            <button type="button" onClick={() => switchScreen(1)} aria-label="下一块屏幕">
              ›
            </button>
          </div>
        ) : null}

        {zoom > 1.01 ? (
          <div className="zoom-badge" role="status">
            <span>{zoom.toFixed(1)}×</span>
            <button type="button" onClick={() => setZoom(1)} aria-label="恢复适应窗口">
              适应
            </button>
          </div>
        ) : null}
      </div>

      {quickInput ? (
        <QuickInput
          mode={settings.inputMode}
          terminal={settings.inputTerminal}
          sendEnter={settings.inputSendEnter}
          onModeChange={(inputMode) => onSettingsChange({ ...settings, inputMode })}
          onTerminalChange={(inputTerminal) => onSettingsChange({ ...settings, inputTerminal })}
          onSendEnterChange={(inputSendEnter) => onSettingsChange({ ...settings, inputSendEnter })}
          onSend={quickSend}
          onEnter={quickEnter}
          onClose={() => setQuickInput(false)}
          onAdvanced={() => {
            setQuickInput(false);
            setTextSheet(true);
          }}
          notify={notify}
        />
      ) : null}

      {!keyboardOpen ? (
        <div className="mobile-dock">
          <button type="button" onClick={() => setKeyboardOpen(true)}>
            <Icon name="keyboard" size={19} />
            <span>键盘</span>
          </button>
          <button type="button" onClick={() => setShortcutSheet(true)}>
            <Icon name="command" size={19} />
            <span>快捷键</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setKeyboardOpen(false);
              setQuickInput(true);
            }}
          >
            <Icon name="text" size={19} />
            <span>文本</span>
          </button>
          <button type="button" className={zoom > 1.01 ? 'is-on' : ''} onClick={toggleZoom}>
            <Icon name="zoom" size={19} />
            <span>{zoom > 1.01 ? `${zoom.toFixed(1)}×` : '放大'}</span>
          </button>
        </div>
      ) : null}

      {keyboardOpen ? (
        <div className="keyboard-shell">
          <ShortcutBar shortcuts={quickShortcuts} onSend={sendShortcut} onAll={() => setShortcutSheet(true)} />
          <VirtualKeyboard
            modKey={settings.modKey}
            sticky={settings.stickyModifiers}
            haptics={settings.haptics}
            onKey={sendKey}
            onText={() => {
              setKeyboardOpen(false);
              setQuickInput(true);
            }}
            onHide={() => setKeyboardOpen(false)}
          />
        </div>
      ) : null}

      {shortcutSheet ? (
        <ShortcutSheet
          modKey={settings.modKey}
          customShortcuts={settings.customShortcuts}
          onSend={sendShortcut}
          onEditCustom={() => {
            setShortcutSheet(false);
            onShortcutsOpen();
          }}
          onClose={() => setShortcutSheet(false)}
        />
      ) : null}
      {textSheet ? <TextSheet onClose={() => setTextSheet(false)} onType={typeText} onPaste={pasteText} /> : null}
      {clipboardSheet ? (
        <ClipboardSheet
          remoteText={remoteClipboard}
          onClose={() => setClipboardSheet(false)}
          onSetClipboard={setClipboard}
          onPaste={pasteText}
          notify={notify}
        />
      ) : null}
    </div>
  );
}
