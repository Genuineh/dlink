'use client';

import { useEffect, useRef, useState } from 'react';
import { readClipboard } from '../lib/clipboard';
import { preferClipboard, type TextMode } from '../lib/textInput';
import { Icon } from './Icon';

const MODE_LABELS: Record<TextMode, string> = {
  auto: '自动',
  paste: '粘贴',
  type: '键入',
};

export function QuickInput({
  mode,
  terminal,
  sendEnter,
  onModeChange,
  onTerminalChange,
  onSendEnterChange,
  onSend,
  onEnter,
  onClose,
  onAdvanced,
  notify,
}: {
  mode: TextMode;
  terminal: boolean;
  sendEnter: boolean;
  onModeChange: (mode: TextMode) => void;
  onTerminalChange: (value: boolean) => void;
  onSendEnterChange: (value: boolean) => void;
  onSend: (text: string, options: { terminal: boolean; mode: Exclude<TextMode, 'auto'> }) => Promise<void>;
  onEnter: () => void;
  onClose: () => void;
  onAdvanced: () => void;
  notify: (message: string) => void;
}) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => areaRef.current?.focus(), 30);
    return () => window.clearTimeout(timer);
  }, []);

  const resolved = (value: string): Exclude<TextMode, 'auto'> =>
    mode === 'auto' ? (preferClipboard(value) ? 'paste' : 'type') : mode;

  const submit = async (appendEnter = sendEnter) => {
    const value = text;
    if (!value.length || sending) return;
    setSending(true);
    try {
      await onSend(value, { terminal, mode: resolved(value) });
      setText('');
      if (appendEnter) onEnter();
      areaRef.current?.focus();
    } finally {
      setSending(false);
    }
  };

  const focusInput = () => {
    // Keep the system IME attached after tapping any control in this panel.
    areaRef.current?.focus();
  };

  const pasteLocal = async () => {
    const value = await readClipboard();
    if (value === null) {
      notify('无法读取本机剪贴板。');
      return;
    }
    if (!value) {
      notify('本机剪贴板为空。');
      return;
    }
    setText(value);
    focusInput();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || composingRef.current) return;
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <section className="quick-input" aria-label="输入法直连">
      <header className="quick-input-head">
        <span className="quick-input-title">
          <Icon name="text" size={15} /> 输入法直连
        </span>
        <div className="quick-input-modes" role="group" aria-label="发送方式">
          {(['auto', 'paste', 'type'] as TextMode[]).map((value) => (
            <button
              key={value}
              type="button"
              className={mode === value ? 'is-on' : ''}
              onClick={() => {
                onModeChange(value);
                focusInput();
              }}
            >
              {MODE_LABELS[value]}
            </button>
          ))}
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="关闭输入法直连">
          <Icon name="chevron-down" size={17} />
        </button>
      </header>

      <div className="quick-input-row">
        <textarea
          ref={areaRef}
          value={text}
          rows={1}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          placeholder="用系统输入法输入，Enter 发送…"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
        />
        <button
          type="button"
          className="button button-primary button-small quick-input-send"
          disabled={!text.length || sending}
          onClick={() => void submit()}
        >
          {sending ? '…' : '发送'}
        </button>
      </div>

      <div className="quick-input-foot">
        <button type="button" className="text-button" onClick={() => void pasteLocal()}>
          <Icon name="clipboard" size={13} /> 本机剪贴板
        </button>
        <label className="check-row">
          <input
            type="checkbox"
            checked={terminal}
            onChange={(event) => {
              onTerminalChange(event.target.checked);
              focusInput();
            }}
          />
          <span>终端</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={sendEnter}
            onChange={(event) => {
              onSendEnterChange(event.target.checked);
              focusInput();
            }}
          />
          <span>发送后回车</span>
        </label>
        <span className="quick-input-hint">
          {mode === 'auto' ? (preferClipboard(text) ? '将用粘贴' : '将逐字键入') : MODE_LABELS[mode]}
          {' · Shift+Enter 换行'}
        </span>
        <button type="button" className="text-button" onClick={onAdvanced}>
          高级
        </button>
      </div>
    </section>
  );
}
