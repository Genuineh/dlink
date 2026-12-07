'use client';

import { LOCAL_MOD_KEYS, LOCAL_MOD_LABELS, MOD_LABELS, type ModKey } from '../lib/keys';
import {
  QUALITY_PRESETS,
  type QualityPreset,
  type MachineProfile,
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
  machines,
  onChange,
  onOpenShortcuts,
  onClose,
  onClearAll,
}: {
  settings: Settings;
  machines: MachineProfile[];
  onChange: (settings: Settings) => void;
  onOpenShortcuts: () => void;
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
          <span className="footer-note">{machines.length} 台已保存电脑</span>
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
        <div className="field">
          <span>本地 Mod 替代键</span>
          <div className="segmented" role="group" aria-label="本地 Mod 替代键">
            {LOCAL_MOD_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                className={settings.localMod === key ? 'is-on' : ''}
                onClick={() => update('localMod', key)}
              >
                {LOCAL_MOD_LABELS[key]}
              </button>
            ))}
          </div>
          <small className="form-hint">
            物理键盘上按住此键等于按住远端 <code>Mod</code>，绕过 Windows 对 <code>Win+…</code> 的拦截。仅当前画面聚焦时生效，输入框不受影响；该键本身不再发送原功能（例如右 Ctrl 不再当 Ctrl），另一个 Ctrl/Alt 仍照常使用。
          </small>
        </div>
        <div className="field">
          <span>自定义组合键</span>
          <div className="shortcut-editor-entry">
            <span className="form-hint">
              {settings.customShortcuts.length
                ? `已配置 ${settings.customShortcuts.length} 条，点击编辑。`
                : '录制任意按键组合，例如 Mod+Shift+Enter。'}
            </span>
            <button type="button" className="button button-secondary button-small" onClick={onOpenShortcuts}>
              <Icon name="command" size={14} /> 编辑组合
            </button>
          </div>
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
        <div className="field">
          <span>输入法默认方式</span>
          <div className="segmented" role="group" aria-label="输入法默认方式">
            {[
              { id: 'auto', label: '自动' },
              { id: 'paste', label: '剪贴板粘贴' },
              { id: 'type', label: '逐字键入' },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                className={settings.inputMode === option.id ? 'is-on' : ''}
                onClick={() => update('inputMode', option.id as Settings['inputMode'])}
              >
                {option.label}
              </button>
            ))}
          </div>
          <small className="form-hint">
            底部“输入法”面板里也可以随时切换；自动模式在检测到中文或 emoji 时改用剪贴板粘贴。
          </small>
        </div>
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
        </div>
        <Toggle
          label="光标圆点"
          hint="远程光标与本地光标不一致时，显示定位圆点。"
          checked={settings.dotCursor}
          onChange={(value) => update('dotCursor', value)}
        />
      </section>

      <section className="settings-section settings-security">
        <h3>
          <Icon name="shield" size={16} /> 安全
        </h3>
        <ul className="security-list">
          <li>TLS 1.2+ 网关，Rust 原生层按 SHA-256 固定证书。</li>
          <li>网关只代理明确列出的回环 VNC 端口。</li>
          <li>访问密码与 VNC 密码只存在本次会话内存，不写入本地存储。</li>
          <li>网关访问密码使用 scrypt 哈希；失败登录限流。</li>
        </ul>
        <button
          type="button"
          className="button button-danger button-small"
          onClick={() => {
            if (window.confirm('删除全部已保存电脑？VNC 密码也会从本次会话清除。')) {
              onClearAll();
              onClose();
            }
          }}
        >
          <Icon name="trash" size={15} /> 删除全部电脑
        </button>
      </section>
    </Modal>
  );
}
