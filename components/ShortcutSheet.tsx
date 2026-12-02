'use client';

import { MOD_LABELS, NIRI_GROUPS, shortcutLabel, type ModKey, type Shortcut } from '../lib/keys';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function ShortcutSheet({
  modKey,
  onSend,
  onClose,
}: {
  modKey: ModKey;
  onSend: (shortcut: Shortcut) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      title="niri 快捷键"
      eyebrow={`Mod = ${MOD_LABELS[modKey]}`}
      onClose={onClose}
      wide
      footer={
        <p className="sheet-note">
          Windows 会拦截部分 <code>Win+…</code> 组合。若物理键盘冲突，可在设置中把 Mod 映射为 Alt，并在 niri 配置中同步修改。
        </p>
      }
    >
      <div className="shortcut-groups">
        {NIRI_GROUPS.map((group) => (
          <section key={group.id} className="shortcut-group">
            <h3>{group.label}</h3>
            <div className="shortcut-grid">
              {group.shortcuts.map((shortcut) => (
                <button
                  key={shortcut.id}
                  type="button"
                  className="shortcut-row"
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => onSend(shortcut)}
                >
                  <span>{shortcut.label}</span>
                  <kbd>{shortcutLabel(shortcut.keys)}</kbd>
                </button>
              ))}
            </div>
          </section>
        ))}
        <section className="shortcut-group">
          <h3>系统</h3>
          <div className="shortcut-grid">
            {[
              { id: 'ctrl-alt-del', label: 'Ctrl+Alt+Del', keys: ['ControlLeft', 'AltLeft', 'Delete'] },
              { id: 'escape', label: 'Esc', keys: ['Escape'] },
              { id: 'tab', label: 'Tab', keys: ['Tab'] },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className="shortcut-row"
                onPointerDown={(event) => event.preventDefault()}
                onClick={() =>
                  onSend({
                    id: item.id,
                    label: item.label,
                    keys: item.keys,
                  })
                }
              >
                <span>{item.label}</span>
                <kbd>{item.keys.map((key) => (key === 'Mod' ? 'Mod' : key.replace(/^(Key|Digit)/, '').replace(/Left$/, ''))).join('+')}</kbd>
              </button>
            ))}
          </div>
          <p className="inline-note">
            <Icon name="shield" size={14} /> 快捷键直接注入当前焦点画面，不经过系统输入法。
          </p>
        </section>
      </div>
    </Modal>
  );
}
