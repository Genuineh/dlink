'use client';

import { useState } from 'react';
import type { MachineProfile } from '../lib/model';
import { errorMessage } from '../lib/transport';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function UnlockDialog({
  machine,
  onClose,
  onUnlock,
}: {
  machine: MachineProfile;
  onClose: () => void;
  onUnlock: (username: string, password: string) => Promise<void>;
}) {
  const [username, setUsername] = useState(machine.username || 'dlink');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!username.trim() || !password || busy) return;
    setBusy(true);
    setError('');
    try {
      await onUnlock(username.trim(), password);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={machine.name}
      eyebrow={`${machine.host}:${machine.port}`}
      onClose={onClose}
      footer={
        <div className="modal-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            取消
          </button>
          <button type="submit" form="unlock-form" className="button button-primary" disabled={busy}>
            {busy ? '连接中…' : '连接'}
          </button>
        </div>
      }
    >
      <form id="unlock-form" className="form-stack" onSubmit={(event) => void submit(event)}>
        <div className="unlock-head">
          <span className="screen-icon">
            <Icon name="monitor" size={20} />
          </span>
          <p>输入这台电脑的 DLink 访问密码。密码只保留在本次应用会话中。</p>
        </div>
        <label className="field">
          <span>访问账号</span>
          <input
            data-autofocus
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
          />
        </label>
        <label className="field">
          <span>访问密码</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error ? <p className="form-error">{error}</p> : null}
      </form>
    </Modal>
  );
}
