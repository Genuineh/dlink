'use client';

import { MOD_LABELS, NIRI_GROUPS, shortcutLabel, type ModKey, type Shortcut } from '../lib/keys';
import type { CustomShortcut } from '../lib/shortcuts';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function ShortcutSheet({
  modKey,
  customShortcuts,
  onSend,
  onEditCustom,
  onClose,
}: {
  modKey: ModKey;
  customShortcuts: CustomShortcut[];
  onSend: (shortcut: Shortcut) => void;
  onEditCustom: () => void;
  onClose: () => void;
}) {
  const groups = customShortcuts.length
    ? [{ id: 'custom', label: '自定义', shortcuts: customShortcuts }, ...NIRI_GROUPS]
    : NIRI_GROUPS;

  return (
    <Modal
      title="niri 快捷键"
      eyebrow={`Mod = ${MOD_LABELS[modKey]}`}
      onClose={onClose}
      wide
      footer={
        <div className="modal-actions">
          <p className="sheet-note">
            物理键盘冲突可在设置里改用 Alt，或配置本地 Mod 替代键。
          </p>
          <button type="button" className="button button-secondary button-small" onClick={onEditCustom}>
            <Icon name="plus" size={14} /> 自定义组合
          </button>
        </div>
      }
    >
      <div className="shortcut-groups">
        {groups.map((group) => (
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
                <kbd>{shortcutLabel(item.keys)}</kbd>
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
