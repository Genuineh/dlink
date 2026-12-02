'use client';

import { useState } from 'react';
import type { MachineProfile } from '../lib/model';
import { errorMessage } from '../lib/transport';
import { Icon, LogoMark } from './Icon';

export interface ConnectInput {
  host: string;
  port: number;
  username: string;
  password: string;
}

export function Home({
  machines,
  busy,
  connectingMachine,
  onConnectForm,
  onConnectMachine,
  onRemove,
  onOpenPairing,
  onOpenSettings,
}: {
  machines: MachineProfile[];
  busy: boolean;
  connectingMachine: string | null;
  onConnectForm: (input: ConnectInput) => Promise<void>;
  onConnectMachine: (machine: MachineProfile) => void;
  onRemove: (machine: MachineProfile) => void;
  onOpenPairing: () => void;
  onOpenSettings: () => void;
}) {
  const [host, setHost] = useState('');
  const [port, setPort] = useState('6080');
  const [username, setUsername] = useState('dlink');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    const numericPort = Number(port);
    if (!host.trim()) {
      setError('请输入电脑 IP 或主机名。');
      return;
    }
    if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
      setError('端口无效。');
      return;
    }
    if (!username.trim() || !password) {
      setError('请输入访问账号和密码。');
      return;
    }
    try {
      await onConnectForm({
        host: host.trim().replace(/^https?:\/\//i, '').replace(/\/$/, ''),
        port: numericPort,
        username: username.trim(),
        password,
      });
      setPassword('');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  return (
    <div className="home">
      <header className="topbar home-topbar">
        <div className="brand">
          <LogoMark />
          <div>
            <strong>DLink</strong>
            <span>REMOTE DESKTOP</span>
          </div>
        </div>
        <div className="topbar-actions">
          <span className="pill pill-secure">
            <Icon name="shield" size={14} /> TLS + 证书固定
          </span>
          <button type="button" className="icon-button" onClick={onOpenSettings} aria-label="设置">
            <Icon name="settings" />
          </button>
        </div>
      </header>

      <main className="home-main">
        <section className="connect-panel">
          <div className="connect-heading">
            <p className="eyebrow">CONNECT</p>
            <h1>连接电脑</h1>
            <p>输入电脑 IP 和 DLink 访问账号，直接进入桌面。</p>
          </div>

          <form className="connect-form" onSubmit={(event) => void submit(event)}>
            <label className="field connect-host">
              <span>电脑 IP / 主机名</span>
              <input
                data-autofocus
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder="192.168.0.110"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </label>
            <label className="field connect-port">
              <span>端口</span>
              <input
                value={port}
                onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
                inputMode="numeric"
                placeholder="6080"
              />
            </label>
            <label className="field connect-user">
              <span>访问账号</span>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
              />
            </label>
            <label className="field connect-password">
              <span>访问密码</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                placeholder="访问密码"
              />
            </label>
            <button type="submit" className="button button-primary connect-submit" disabled={busy}>
              {busy ? '连接中…' : '连接'}
            </button>
          </form>

          {error ? <p className="form-error connect-error">{error}</p> : null}

          <div className="connect-hint">
            <Icon name="lock" size={13} />
            <span>
              访问账号在电脑上运行 <code>pnpm gateway:setup</code> 时生成，密码保存在
              <code>gateway/.state/access.txt</code>。
            </span>
          </div>
        </section>

        <section className="saved-panel">
          <div className="saved-head">
            <div>
              <p className="eyebrow">SAVED</p>
              <h2>已保存的电脑</h2>
            </div>
            <button type="button" className="text-button" onClick={onOpenPairing}>
              导入配对文件
            </button>
          </div>

          {machines.length ? (
            <div className="machine-list">
              {machines.map((machine) => (
                <article key={machine.id} className="machine-card">
                  <div className="machine-icon">
                    <Icon name="monitor" size={20} />
                  </div>
                  <div className="machine-body">
                    <div className="machine-title">
                      <strong>{machine.name}</strong>
                      <span className={`machine-kind${machine.kind === 'pairing' ? ' is-pairing' : ''}`}>
                        {machine.kind === 'pairing' ? '配对' : machine.username}
                      </span>
                    </div>
                    <p>
                      {machine.host}:{machine.port}
                    </p>
                    <div className="machine-screens">
                      {machine.screens.map((screen) => (
                        <span key={screen.name + (screen.path ?? screen.url)}>{screen.name}</span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="button button-secondary button-small"
                    disabled={connectingMachine === machine.id}
                    onClick={() => onConnectMachine(machine)}
                  >
                    {connectingMachine === machine.id ? '连接中…' : '连接'}
                  </button>
                  <button
                    type="button"
                    className="icon-button machine-remove"
                    onClick={() => onRemove(machine)}
                    aria-label={`删除 ${machine.name}`}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="saved-empty">
              <Icon name="monitor" size={19} />
              <p>连接成功后，这台电脑会保存在这里，下次只需输入密码。</p>
            </div>
          )}
        </section>

        <details className="first-run">
          <summary>第一次使用 / 在电脑上开启网关</summary>
          <div>
            <p>在运行 wayvnc 的电脑上执行：</p>
            <code>pnpm gateway:setup -- --ports 5901 --names HDMI-A-1 --host &lt;电脑IP&gt;</code>
            <code>pnpm gateway</code>
            <p>然后把 <code>gateway/.state/access.txt</code> 里的账号密码填到上方。</p>
          </div>
        </details>
      </main>
    </div>
  );
}
