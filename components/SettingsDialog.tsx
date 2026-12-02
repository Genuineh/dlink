'use client';

import { MOD_LABELS, type ModKey } from '../lib/keys';
import {
  QUALITY_PRESETS,
  type QualityPreset,
  type ScreenProfile,
  type Settings,
} from '../lib/model';
import { Icon } from './Icon';
import { Modal } from './Modal';

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

export function SettingsDialog({
  settings,
  profiles,
  onChange,
  onClose,
  onClearAll,
}: {
  settings: Settings;
  profiles: ScreenProfile[];
  onChange: (settings: Settings) => void;
  onClose: () => void;
  onClearAll: () => void;
}) {
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });

  return (
    <Modal
      title="设置"
      eyebrow="输入 · 画质 · 安全"
      onClose={onClose}
      wide
      footer={
        <div className="modal-actions">
          <span className="footer-note">{profiles.length} 个已配对画面</span>
          <button type="button" className="button button-primary" onClick={onClose}>
            完成
          </button>
        </div>
      }
    >
      <section className="settings-section">
        <h3>输入</h3>
        <div className="field">
          <span>niri Mod 键</span>
          <div className="segmented" role="group" aria-label="niri Mod 键">
            {(['super', 'alt', 'ctrl'] as ModKey[]).map((key) => (
              <button
                key={key}
                type="button"
                className={settings.modKey === key ? 'is-on' : ''}
                onClick={() => update('modKey', key)}
              >
                {MOD_LABELS[key]}
              </button>
            ))}
          </div>
          <small className="form-hint">
            默认对应 niri 的 <code>Mod</code>（Super）。Windows 会拦截部分 Win 组合键，冲突时可改用 Alt，并同步修改 niri。
          </small>
        </div>
        <Toggle
          label="粘滞修饰键"
          hint="点一下 Mod/Ctrl/Shift，再按目标键，适合触屏组合键。"
          checked={settings.stickyModifiers}
          onChange={(value) => update('stickyModifiers', value)}
        />
        <Toggle
          label="触感反馈"
          hint="Android 上按键时短振动。"
          checked={settings.haptics}
          onChange={(value) => update('haptics', value)}
        />
        <Toggle
          label="进入控制后显示键盘"
          hint="触屏设备打开控制台时自动展开虚拟键盘。"
          checked={settings.keyboardAutoShow}
          onChange={(value) => update('keyboardAutoShow', value)}
        />
      </section>

      <section className="settings-section">
        <h3>显示</h3>
        <div className="settings-grid">
          <label className="field">
            <span>画质</span>
            <select value={settings.quality} onChange={(event) => update('quality', event.target.value as QualityPreset)}>
              {Object.entries(QUALITY_PRESETS).map(([key, preset]) => (
                <option key={key} value={key}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>缩放</span>
            <select
              value={settings.scaleMode}
              onChange={(event) => update('scaleMode', event.target.value as Settings['scaleMode'])}
            >
              <option value="fit">适应窗口</option>
              <option value="actual">原始大小（可滚动）</option>
            </select>
          </label>
          <label className="field">
            <span>多屏布局</span>
            <select
              value={settings.grid}
              onChange={(event) => update('grid', event.target.value as Settings['grid'])}
            >
              <option value="auto">自动</option>
              <option value="row">横排</option>
              <option value="column">竖排</option>
              <option value="grid">宫格</option>
            </select>
          </label>
        </div>
        <Toggle
          label="光标圆点"
          hint="远程光标与本地光标不一致时，显示定位圆点。"
          checked={settings.dotCursor}
          onChange={(value) => update('dotCursor', value)}
        />
      </section>

      <section className="settings-section">
        <h3>多屏输入</h3>
        <Toggle
          label="按键广播到全部画面"
          hint="虚拟键盘和 niri 快捷键同时发送到所有已连接画面；物理键盘仍只作用于焦点画面。"
          checked={settings.broadcastInput}
          onChange={(value) => update('broadcastInput', value)}
        />
      </section>

      <section className="settings-section settings-security">
        <h3>
          <Icon name="shield" size={16} /> 安全
        </h3>
        <ul className="security-list">
          <li>TLS 1.2+ 网关，Rust 原生层按 SHA-256 固定证书。</li>
          <li>网关只代理明确列出的回环 VNC 端口。</li>
          <li>VNC 密码只存在本次会话内存，不写入本地存储。</li>
          <li>配对令牌保存在画面地址中；不在日志里输出。</li>
        </ul>
        <button
          type="button"
          className="button button-danger button-small"
          onClick={() => {
            if (window.confirm('删除全部已配对画面？VNC 密码也会从本次会话清除。')) {
              onClearAll();
              onClose();
            }
          }}
        >
          <Icon name="trash" size={15} /> 删除全部画面
        </button>
      </section>
    </Modal>
  );
}
