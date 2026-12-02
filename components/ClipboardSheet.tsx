'use client';

import { useState } from 'react';
import { readClipboard, writeClipboard } from '../lib/clipboard';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function ClipboardSheet({
  remoteText,
  onClose,
  onSetClipboard,
  onPaste,
  notify,
}: {
  remoteText: string;
  onClose: () => void;
  onSetClipboard: (text: string) => void;
  onPaste: (text: string, terminal: boolean) => Promise<void> | void;
  notify: (message: string) => void;
}) {
  const [localText, setLocalText] = useState('');
  const [terminal, setTerminal] = useState(false);
  const [busy, setBusy] = useState(false);

  const readLocal = async () => {
    const text = await readClipboard();
    if (text === null) {
      notify('无法读取本机剪贴板，请手动粘贴。');
      return;
    }
    setLocalText(text);
    notify('已读取本机剪贴板。');
  };

  const copyRemote = async () => {
    if (!remoteText) {
      notify('远程剪贴板目前为空。');
      return;
    }
    notify((await writeClipboard(remoteText)) ? '远程剪贴板已复制到本机。' : '复制失败。');
  };

  const syncAndPaste = async () => {
    if (!localText || busy) return;
    setBusy(true);
    try {
      await onPaste(localText, terminal);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="剪贴板桥"
      eyebrow="本机 ↔ 远程"
      onClose={onClose}
      footer={
        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            关闭
          </button>
          <button
            type="button"
            className="button button-secondary"
            disabled={!localText || busy}
            onClick={() => {
              onSetClipboard(localText);
            }}
          >
            仅设为远程剪贴板
          </button>
          <button type="button" className="button button-primary" disabled={!localText || busy} onClick={syncAndPaste}>
            {busy ? '粘贴中…' : '同步并粘贴'}
          </button>
        </div>
      }
    >
      <label className="field">
        <span>远程剪贴板（当前会话）</span>
        <textarea value={remoteText} readOnly rows={3} placeholder="尚未收到远程剪贴板内容。" />
      </label>
      <button type="button" className="button button-ghost button-small align-start" onClick={copyRemote}>
        <Icon name="copy" size={15} /> 复制远程内容到本机
      </button>

      <div className="field-spacer" />

      <label className="field">
        <span>发送到远程</span>
        <textarea
          data-autofocus
          value={localText}
          onChange={(event) => setLocalText(event.target.value)}
          rows={5}
          placeholder="在此粘贴，或从本机剪贴板读取。"
          spellCheck={false}
        />
      </label>
      <div className="inline-actions">
        <button type="button" className="button button-ghost button-small" onClick={readLocal}>
          <Icon name="clipboard" size={15} /> 读取本机剪贴板
        </button>
        <label className="check-row">
          <input type="checkbox" checked={terminal} onChange={(event) => setTerminal(event.target.checked)} />
          <span>终端：Ctrl+Shift+V</span>
        </label>
      </div>
      <p className="form-hint">
        “同步并粘贴”会先写入远程剪贴板，再发送 Ctrl+V。若目标应用不支持剪贴板协议，可改用“向远程输入”。
      </p>
    </Modal>
  );
}
