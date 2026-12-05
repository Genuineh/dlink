'use client';

import { useState } from 'react';
import { MOD_LABELS, shortcutLabel, type LocalModKey, type ModKey } from '../lib/keys';
import { newCustomShortcutId, normalizeShortcutKeys, type CustomShortcut } from '../lib/shortcuts';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { ShortcutRecorder } from './ShortcutRecorder';

interface Draft {
  id: string;
  label: string;
  keys: string[];
}

export function ShortcutEditor({
  modKey,
  localMod,
  shortcuts,
  onSave,
  onClose,
}: {
  modKey: ModKey;
  localMod: LocalModKey;
  shortcuts: CustomShortcut[];
  onSave: (shortcuts: CustomShortcut[]) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState<CustomShortcut[]>(shortcuts);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');

  const startNew = () => {
    setError('');
    setDraft({ id: newCustomShortcutId(), label: '', keys: [] });
  };

  const edit = (shortcut: CustomShortcut) => {
    setError('');
    setDraft({ id: shortcut.id, label: shortcut.label, keys: [...shortcut.keys] });
  };

  const saveDraft = () => {
    if (!draft) return;
    const keys = normalizeShortcutKeys(draft.keys);
    if (!keys) {
      setError('至少需要一个非修饰键，例如 Enter 或 Q。');
      return;
    }
    const label = draft.label.trim().slice(0, 40) || shortcutLabel(keys);
    const entry: CustomShortcut = { id: draft.id, label, keys };
    setList((current) => {
      const exists = current.some((item) => item.id === entry.id);
      return exists
        ? current.map((item) => (item.id === entry.id ? entry : item))
        : [...current, entry];
    });
    setDraft(null);
    setError('');
  };

  return (
    <Modal
      title="自定义快捷键"
      eyebrow={`Mod = ${MOD_LABELS[modKey]}`}
      onClose={onClose}
      wide
      footer={
        <div className="modal-actions">
          <span className="footer-note">{list.length} 条自定义组合</span>
          <div className="footer-actions">
            <button type="button" className="button button-ghost" onClick={onClose}>
              取消
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                onSave(list);
                onClose();
              }}
            >
              保存
            </button>
          </div>
        </div>
      }
    >
      <section className="settings-section">
        <div className="shortcut-editor-head">
          <p className="inline-note">
            <Icon name="command" size={14} /> 这些组合会出现在快捷键条和快捷键面板里，点击即发送到当前画面。
          </p>
          <button type="button" className="button button-secondary button-small" onClick={startNew}>
            <Icon name="plus" size={14} /> 新建组合
          </button>
        </div>

        {draft ? (
          <div className="shortcut-draft">
            <label className="field">
              <span>名称</span>
              <input
                value={draft.label}
                onChange={(event) => setDraft({ ...draft, label: event.target.value })}
                placeholder="例如 打开文件管理器"
                maxLength={40}
                spellCheck={false}
              />
            </label>
            <ShortcutRecorder
              modKey={modKey}
              localMod={localMod}
              value={draft.keys}
              onChange={(keys) => setDraft({ ...draft, keys })}
              onCancel={() => setDraft(null)}
            />
            {error ? <p className="form-error">{error}</p> : null}
            <div className="recorder-actions">
              <button type="button" className="button button-ghost button-small" onClick={() => setDraft(null)}>
                取消
              </button>
              <button type="button" className="button button-primary button-small" onClick={saveDraft}>
                保存这条
              </button>
            </div>
          </div>
        ) : null}

        {list.length ? (
          <div className="shortcut-list">
            {list.map((shortcut) => (
              <div key={shortcut.id} className="shortcut-item">
                <div>
                  <strong>{shortcut.label}</strong>
                  <kbd>{shortcutLabel(shortcut.keys)}</kbd>
                </div>
                <div className="shortcut-item-actions">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => edit(shortcut)}
                    aria-label={`编辑 ${shortcut.label}`}
                  >
                    <Icon name="settings" size={15} />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setList((current) => current.filter((entry) => entry.id !== shortcut.id))}
                    aria-label={`删除 ${shortcut.label}`}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="saved-empty">
            <Icon name="command" size={19} />
            <p>还没有自定义组合。新建后可以录任意键盘组合，例如 Mod+Shift+Enter。</p>
          </div>
        )}
      </section>
    </Modal>
  );
}
