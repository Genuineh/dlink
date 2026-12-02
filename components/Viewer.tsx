'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLandscape, useWakeLock } from '../lib/hooks';
import { MOD_LABELS, NIRI_GROUPS, chordStrokes, resolveKeys, shortcutLabel, type Shortcut } from '../lib/keys';
import { layoutFor } from '../lib/layout';
import type { ScreenProfile, Settings } from '../lib/model';
import { setAppFullscreen } from '../lib/transport';
import { ClipboardSheet } from './ClipboardSheet';
import { Icon, LogoMark } from './Icon';
import { Pane, type PaneHandle, type PaneStatus } from './Pane';
import { ShortcutBar } from './ShortcutBar';
import { ShortcutSheet } from './ShortcutSheet';
import { TextSheet } from './TextSheet';
import { VirtualKeyboard } from './VirtualKeyboard';

const QUICK_SHORTCUTS: Shortcut[] = [
  ...NIRI_GROUPS[0].shortcuts,
  ...NIRI_GROUPS[1].shortcuts.slice(0, 4),
];

const STATUS_LABEL: Record<PaneStatus, string> = {
  connecting: '连接中',
  connected: '已连接',
  auth: '等待密码',
  disconnected: '已断开',
  error: '失败',
};

export function Viewer({
  profiles,
  settings,
  onSettingsChange,
  onSettingsOpen,
  onExit,
  notify,
}: {
  profiles: ScreenProfile[];
  settings: Settings;
  onSettingsChange: (settings: Settings) => void;
  onSettingsOpen: () => void;
  onExit: () => void;
  notify: (message: string) => void;
}) {
  const landscape = useLandscape();
  const grid = layoutFor(profiles.length, settings.grid, landscape);
  const panes = useRef(new Map<string, PaneHandle>());
  const [focused, setFocused] = useState(profiles[0]?.id ?? '');
  const [statuses, setStatuses] = useState<Record<string, PaneStatus>>({});
  const [keyboardOpen, setKeyboardOpen] = useState(() => {
    if (!settings.keyboardAutoShow) return false;
    return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  });
  const [shortcutSheet, setShortcutSheet] = useState(false);
  const [textSheet, setTextSheet] = useState(false);
  const [clipboardSheet, setClipboardSheet] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [remoteClipboard, setRemoteClipboard] = useState('');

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
    if (!profiles.some((profile) => profile.id === focused)) setFocused(profiles[0]?.id ?? '');
  }, [focused, profiles]);

  const register = useCallback((id: string, handle: PaneHandle | null) => {
    if (handle) panes.current.set(id, handle);
    else panes.current.delete(id);
  }, []);

  const onStatus = useCallback((id: string, status: PaneStatus) => {
    setStatuses((current) => (current[id] === status ? current : { ...current, [id]: status }));
  }, []);

  const targets = useCallback((): PaneHandle[] => {
    if (settings.broadcastInput) {
      return profiles
        .map((profile) => panes.current.get(profile.id))
        .filter((handle): handle is PaneHandle => Boolean(handle?.isConnected()));
    }
    const handle = panes.current.get(focused) ?? profiles.map((profile) => panes.current.get(profile.id)).find((item) => item?.isConnected());
    return handle ? [handle] : [];
  }, [focused, profiles, settings.broadcastInput]);

  const sendKey = useCallback(
    (keysym: number, code: string, down: boolean) => {
      for (const handle of targets()) handle.sendKey(keysym, code, down);
    },
    [targets],
  );

  const sendShortcut = useCallback(
    (shortcut: Shortcut) => {
      if (!targets().length) {
        notify('没有已连接的画面。');
        return;
      }
      const keys = resolveKeys(shortcut.keys, settings.modKey);
      const plan = chordStrokes(keys);
      for (const handle of targets()) {
        for (const stroke of plan.down) handle.sendKey(stroke.keysym, stroke.code, true);
        for (const stroke of plan.up) handle.sendKey(stroke.keysym, stroke.code, false);
      }
      notify(`已发送 ${shortcutLabel(shortcut.keys)}`);
    },
    [notify, settings.modKey, targets],
  );

  const typeText = async (text: string) => {
    const list = targets();
    if (!list.length) {
      notify('没有已连接的画面。');
      return;
    }
    await Promise.all(list.map((handle) => handle.typeText(text)));
    notify('文本已发送。');
  };

  const pasteText = async (text: string, terminal: boolean) => {
    const list = targets();
    if (!list.length) {
      notify('没有已连接的画面。');
      return;
    }
    await Promise.all(list.map((handle) => handle.pasteText(text, terminal)));
    notify('已写入剪贴板并发送粘贴。');
  };

  const setClipboard = (text: string) => {
    const list = targets();
    if (!list.length) {
      notify('没有已连接的画面。');
      return;
    }
    for (const handle of list) handle.setClipboard(text);
    notify('已写入远程剪贴板。');
  };

  const toggleFullscreen = async () => {
    try {
      const next = await setAppFullscreen(!fullscreen);
      setFullscreen(next);
    } catch {
      notify('当前环境不支持全屏。');
    }
  };

  const exit = async () => {
    if (fullscreen) {
      await setAppFullscreen(false).catch(() => {});
    }
    onExit();
  };

  const connectedCount = Object.values(statuses).filter((status) => status === 'connected').length;
  const focusedProfile = profiles.find((profile) => profile.id === focused) ?? profiles[0];
  const focusedStatus = focusedProfile ? statuses[focusedProfile.id] : undefined;
  const emptyCells = Math.max(0, grid.cols * grid.rows - profiles.length);

  const openClipboard = () => {
    setRemoteClipboard(focusedProfile ? panes.current.get(focusedProfile.id)?.remoteClipboard() ?? '' : '');
    setClipboardSheet(true);
  };

  const quickShortcuts = useMemo(() => QUICK_SHORTCUTS, []);

  return (
    <div className="viewer">
      <header className="viewer-bar">
        <div className="viewer-left">
          <button type="button" className="icon-button" onClick={() => void exit()} aria-label="返回控制台">
            <Icon name="arrow-left" />
          </button>
          <div className="viewer-brand">
            <LogoMark size={30} />
            <div>
              <strong>{focusedProfile?.name ?? '控制台'}</strong>
              <span>
                {connectedCount}/{profiles.length} 已连接
                {focusedStatus && focusedStatus !== 'connected'
                  ? ` · 焦点${STATUS_LABEL[focusedStatus]}`
                  : profiles.length > 1 && focusedProfile
                    ? ` · 焦点 ${focusedProfile.name}`
                    : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="viewer-controls">
          <label className="toolbar-select" title="多屏布局">
            <Icon name="grid" size={16} />
            <select
              value={settings.grid}
              onChange={(event) => onSettingsChange({ ...settings, grid: event.target.value as Settings['grid'] })}
              aria-label="布局"
            >
              <option value="auto">自动</option>
              <option value="row">横排</option>
              <option value="column">竖排</option>
              <option value="grid">宫格</option>
            </select>
          </label>
          <button
            type="button"
            className="icon-button"
            title={settings.scaleMode === 'fit' ? '切换为原始大小' : '切换为适应窗口'}
            onClick={() => onSettingsChange({ ...settings, scaleMode: settings.scaleMode === 'fit' ? 'actual' : 'fit' })}
            aria-label="切换缩放"
          >
            <Icon name={settings.scaleMode === 'fit' ? 'fit' : 'expand'} />
          </button>
          <button
            type="button"
            className={`icon-button${settings.broadcastInput ? ' is-on' : ''}`}
            title="按键广播到全部画面"
            aria-pressed={settings.broadcastInput}
            onClick={() => onSettingsChange({ ...settings, broadcastInput: !settings.broadcastInput })}
          >
            <Icon name="link" />
          </button>
          <button
            type="button"
            className={`icon-button${keyboardOpen ? ' is-on' : ''}`}
            title="虚拟键盘"
            aria-pressed={keyboardOpen}
            onClick={() => setKeyboardOpen((value) => !value)}
          >
            <Icon name="keyboard" />
          </button>
          <button type="button" className="icon-button" title="niri 快捷键" onClick={() => setShortcutSheet(true)}>
            <Icon name="command" />
          </button>
          <button
            type="button"
            className="icon-button"
            title="向远程输入"
            onClick={() => {
              setKeyboardOpen(false);
              setTextSheet(true);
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

      <div className="viewer-status">
        <span className={`status-dot status-${focusedStatus ?? 'connecting'}`} />
        <span>{MOD_LABELS[settings.modKey]} = niri Mod</span>
        <span className="dot-separator">·</span>
        <span>{settings.broadcastInput ? '按键广播开启' : '按键只到焦点画面'}</span>
        {keyboardOpen ? (
          <>
            <span className="dot-separator">·</span>
            <span>粘滞修饰键{settings.stickyModifiers ? '开启' : '关闭'}</span>
          </>
        ) : null}
      </div>

      <div
        className="wall"
        style={{
          gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
        }}
      >
        {profiles.map((profile) => (
          <Pane
            key={profile.id}
            profile={profile}
            settings={settings}
            focused={focused === profile.id}
            onFocus={setFocused}
            onStatus={onStatus}
            register={register}
          />
        ))}
        {Array.from({ length: emptyCells }, (_, index) => (
          <div key={`empty-${index}`} className="wall-empty" />
        ))}
      </div>

      {!keyboardOpen ? (
        <div className="mobile-dock">
          <button type="button" className={settings.broadcastInput ? 'is-on' : ''} onClick={() => onSettingsChange({ ...settings, broadcastInput: !settings.broadcastInput })}>
            <Icon name="link" size={19} />
            <span>广播</span>
          </button>
          <button type="button" className={keyboardOpen ? 'is-on' : ''} onClick={() => setKeyboardOpen(true)}>
            <Icon name="keyboard" size={19} />
            <span>键盘</span>
          </button>
          <button type="button" onClick={() => setShortcutSheet(true)}>
            <Icon name="command" size={19} />
            <span>快捷键</span>
          </button>
          <button type="button" onClick={() => setTextSheet(true)}>
            <Icon name="text" size={19} />
            <span>输入</span>
          </button>
          <button type="button" onClick={openClipboard}>
            <Icon name="clipboard" size={19} />
            <span>剪贴板</span>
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
              setTextSheet(true);
            }}
            onHide={() => setKeyboardOpen(false)}
          />
        </div>
      ) : null}

      {shortcutSheet ? (
        <ShortcutSheet
          modKey={settings.modKey}
          onSend={sendShortcut}
          onClose={() => setShortcutSheet(false)}
        />
      ) : null}

      {textSheet ? (
        <TextSheet onClose={() => setTextSheet(false)} onType={typeText} onPaste={pasteText} />
      ) : null}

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
