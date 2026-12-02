'use client';

import { useState } from 'react';
import { readClipboard } from '../lib/clipboard';
import { formatFingerprint, parsePairing, pairingScreens, type NewScreen } from '../lib/endpoint';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function PairingDialog({
  onClose,
  onImport,
  notify,
}: {
  onClose: () => void;
  onImport: (screens: NewScreen[]) => void;
  notify: (message: string) => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof parsePairing> | null>(null);

  const inspect = (value: string) => {
    setText(value);
    setError('');
    if (!value.trim()) {
      setPreview(null);
      return;
    }
    try {
      setPreview(parsePairing(value));
    } catch (cause) {
      setPreview(null);
      setError(cause instanceof Error ? cause.message : '配对信息无效。');
    }
  };

  const pasteLocal = async () => {
    const value = await readClipboard();
    if (value === null) {
      notify('无法读取剪贴板，请手动粘贴。');
      return;
    }
    inspect(value);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    inspect(await file.text());
  };

  const confirm = () => {
    try {
      const parsed = parsePairing(text);
      onImport(pairingScreens(parsed));
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '配对信息无效。');
    }
  };

  return (
    <Modal
      title="导入配对"
      eyebrow="一次加入全部输出"
      onClose={onClose}
      wide
      footer={
        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="button button-primary" disabled={!preview} onClick={confirm}>
            导入 {preview ? `${preview.screens.length} 个画面` : ''}
          </button>
        </div>
      }
    >
      <div className="pairing-source">
        <button type="button" className="button button-secondary button-small" onClick={pasteLocal}>
          <Icon name="clipboard" size={15} /> 从剪贴板粘贴
        </button>
        <label className="file-button">
          <Icon name="upload" size={15} /> 选择 pairing.json
          <input type="file" accept=".json,application/json" onChange={(event) => void importFile(event.target.files?.[0])} />
        </label>
      </div>

      <label className="field">
        <span>配对信息</span>
        <textarea
          data-autofocus
          value={text}
          onChange={(event) => inspect(event.target.value)}
          rows={8}
          placeholder={'{\n  "v": 1,\n  "host": "192.168.1.20",\n  ...\n}'}
          spellCheck={false}
          className="mono-input"
        />
      </label>

      {error ? <p className="form-error">{error}</p> : null}

      {preview ? (
        <div className="pairing-preview">
          <header>
            <div>
              <p className="eyebrow">已识别</p>
              <h3>{preview.name}</h3>
            </div>
            <span className="pill pill-ok">
              <Icon name="shield" size={13} /> {preview.host}:{preview.port}
            </span>
          </header>
          <ul>
            {preview.screens.map((screen) => (
              <li key={screen.path}>
                <Icon name="monitor" size={16} />
                <span>{screen.name}</span>
                {screen.vncUsername ? <small>用户 {screen.vncUsername}</small> : null}
              </li>
            ))}
          </ul>
          <p className="fingerprint-preview">
            证书固定 <code>{formatFingerprint(preview.fingerprint)}</code>
          </p>
        </div>
      ) : (
        <div className="inline-note">
          <Icon name="lock" size={14} />
          配对文件包含访问令牌。DLink 只把它保存为画面的加密地址，不会上传到任何服务器。
        </div>
      )}
    </Modal>
  );
}
