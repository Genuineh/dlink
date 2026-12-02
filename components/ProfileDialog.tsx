'use client';

import { useState } from 'react';
import { formatFingerprint, normalizeFingerprint, splitEndpoint } from '../lib/endpoint';
import { uid } from '../lib/transport';
import type { ScreenProfile } from '../lib/model';
import { Modal } from './Modal';

function safeFingerprint(value: string): string {
  try {
    return `${formatFingerprint(value).slice(0, 47)}…`;
  } catch {
    return '等待完整的 64 位十六进制指纹…';
  }
}

export function ProfileDialog({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (profile: ScreenProfile) => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [fingerprint, setFingerprint] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const parts = splitEndpoint(url);
      const pin = normalizeFingerprint(fingerprint);
      onAdd({
        id: uid(),
        name: name.trim() || `${parts.host}:${parts.port}`,
        url: parts.url,
        fingerprint: pin,
        gatewayName: '手动配对',
        ...(username.trim() ? { vncUsername: username.trim() } : {}),
        createdAt: Date.now(),
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '地址或指纹无效。');
    }
  };

  return (
    <Modal
      title="手动添加画面"
      eyebrow="WSS + 证书固定"
      onClose={onClose}
      footer={
        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" form="profile-form" className="button button-primary">
            添加画面
          </button>
        </div>
      }
    >
      <form id="profile-form" className="form-stack" onSubmit={submit}>
        <p className="form-hint">
          推荐在首页使用“导入配对”，一次加入网关的全部输出。手动模式需要从 <code>pairing.json</code> 中复制完整地址和 SHA-256 指纹。
        </p>
        <label className="field">
          <span>名称</span>
          <input
            data-autofocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="例如：工作室 · DP-1"
            maxLength={60}
          />
        </label>
        <label className="field">
          <span>加密地址</span>
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="wss://192.168.1.20:6080/xxxxxxxx"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label className="field">
          <span>证书 SHA-256 指纹</span>
          <input
            value={fingerprint}
            onChange={(event) => setFingerprint(event.target.value)}
            placeholder="sha256:AA:BB:CC…"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="mono-input"
          />
        </label>
        <label className="field">
          <span>VNC 用户名（可选）</span>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="大多数 wayvnc 不需要用户名"
            autoComplete="username"
          />
        </label>
        {fingerprint ? (
          <p className="fingerprint-preview">
            指纹预览 <code>{safeFingerprint(fingerprint)}</code>
          </p>
        ) : null}
        {error ? <p className="form-error">{error}</p> : null}
      </form>
    </Modal>
  );
}
