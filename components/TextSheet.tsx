'use client';

import { useState } from 'react';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function TextSheet({
  onClose,
  onType,
  onPaste,
}: {
  onClose: () => void;
  onType: (text: string) => Promise<void> | void;
  onPaste: (text: string, terminal: boolean) => Promise<void> | void;
}) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'type' | 'paste' | null>(null);
  const [terminal, setTerminal] = useState(false);
  const [sending, setSending] = useState(false);
  const hasWide = /[^\x00-\x7f]/.test(text);
  const selected = mode ?? (hasWide ? 'paste' : 'type');

  const submit = async () => {
    if (!text.length || sending) return;
    setSending(true);
    try {
      if (selected === 'paste') await onPaste(text, terminal);
      else await onType(text);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      title="向远程输入"
      eyebrow="IME / 文本 / 剪贴板"
      onClose={onClose}
      footer={
        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="button button-primary" disabled={!text.length || sending} onClick={submit}>
            {sending ? '发送中…' : selected === 'paste' ? '发送并粘贴' : '逐字键入'}
          </button>
        </div>
      }
    >
      <label className="field">
        <span>文本内容</span>
        <textarea
          data-autofocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={5}
          placeholder="输入或粘贴文本。中文、emoji 建议使用剪贴板方式。"
          spellCheck={false}
        />
      </label>

      <div className="segmented" role="group" aria-label="输入方式">
        <button
          type="button"
          className={selected === 'type' ? 'is-on' : ''}
          onClick={() => setMode('type')}
        >
          逐字键入
        </button>
        <button
          type="button"
          className={selected === 'paste' ? 'is-on' : ''}
          onClick={() => setMode('paste')}
        >
          剪贴板 + 粘贴
        </button>
      </div>

      {selected === 'paste' ? (
        <>
          <p className="form-hint">
            写入远程剪贴板后再发送 <kbd>Ctrl+V</kbd>。远程剪贴板内容可能被其他客户端覆盖。
          </p>
          <label className="check-row">
            <input type="checkbox" checked={terminal} onChange={(event) => setTerminal(event.target.checked)} />
            <span>终端应用（改用 Ctrl+Shift+V）</span>
          </label>
        </>
      ) : (
        <p className="form-hint">
          逐字符发送 Unicode keysym。ASCII 最可靠；部分 Wayland 应用无法接收 CJK 组合字符。
          {hasWide ? ' 检测到非 ASCII 字符，已默认切换到剪贴板。' : ''}
        </p>
      )}

      <div className="inline-note">
        <Icon name="keyboard" size={14} />
        也可以收起此窗口，使用虚拟键盘上的 Ctrl / Shift / Mod 组合键。
      </div>
    </Modal>
  );
}
