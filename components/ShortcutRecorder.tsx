'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { KEYS, LOCAL_MOD_LABELS, MOD_LABELS, localModMapping, type LocalModKey, type ModKey } from '../lib/keys';
import { CODE_TO_KEY_ID, isModifierKey } from '../lib/shortcuts';
import { Icon } from './Icon';

const MAX_KEYS = 6;

const MODIFIER_CODE_TO_ID: Record<string, string> = {
  ShiftLeft: 'ShiftLeft',
  ShiftRight: 'ShiftRight',
  ControlLeft: 'ControlLeft',
  AltLeft: 'AltLeft',
};

function keyLabel(id: string, modKey: ModKey): string {
  if (id === 'Mod') return `Mod (${MOD_LABELS[modKey]})`;
  return KEYS[id]?.label ?? id;
}

export function ShortcutRecorder({
  modKey,
  localMod,
  value,
  onChange,
  onCancel,
}: {
  modKey: ModKey;
  localMod: LocalModKey;
  value: string[];
  onChange: (keys: string[]) => void;
  onCancel: () => void;
}) {
  const [recording, setRecording] = useState(true);
  const [hint, setHint] = useState('按下组合键：先按修饰键，再按主键。');
  const valueRef = useRef(value);
  valueRef.current = value;
  const localModRef = useRef(localMod);
  localModRef.current = localMod;

  const codeToId = useMemo(() => {
    const mapping = localModMapping(localModRef.current);
    const localKeyId = mapping
      ? Object.values(KEYS).find((key) => key.code === mapping.code)?.id
      : undefined;
    return (code: string): string | null => {
      if (code === 'MetaLeft' || code === 'MetaRight') return 'Mod';
      if (localKeyId && CODE_TO_KEY_ID[code] === localKeyId) return 'Mod';
      if (MODIFIER_CODE_TO_ID[code]) return MODIFIER_CODE_TO_ID[code];
      return CODE_TO_KEY_ID[code] ?? null;
    };
  }, [localMod]);

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onCancel();
        return;
      }
      const id = codeToId(event.code);
      if (!id) {
        setHint(`无法识别 ${event.code}，换一个键。`);
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      const current = valueRef.current;
      if (isModifierKey(id)) {
        if (current.includes(id) || current.length >= MAX_KEYS) return;
        onChange([...current, id]);
        setHint('继续按主键，或直接保存。');
        return;
      }
      if (event.repeat) return;
      const modifiers = current.filter((key) => isModifierKey(key));
      onChange([...modifiers, id].slice(-MAX_KEYS));
      setRecording(false);
      setHint('已录入，点保存。');
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [codeToId, onCancel, onChange, recording]);

  const removeKey = (id: string) => {
    onChange(value.filter((key) => key !== id));
    setHint('已修改，可继续录入。');
  };

  const insertMod = () => {
    if (value.includes('Mod')) return;
    onChange(['Mod', ...value]);
    setHint('已插入 Mod。');
  };

  return (
    <div className="shortcut-recorder">
      <div className={`recorder-display${recording ? ' is-recording' : ''}`}>
        {value.length ? (
          value.map((id) => (
            <button
              key={id}
              type="button"
              className="recorder-key"
              onClick={() => removeKey(id)}
              aria-label={`移除 ${keyLabel(id, modKey)}`}
            >
              {keyLabel(id, modKey)}
              <Icon name="close" size={11} />
            </button>
          ))
        ) : (
          <span className="recorder-empty">{recording ? '等待按键…' : '还没有按键'}</span>
        )}
      </div>
      <p className="recorder-hint">
        {hint}
        {localMod !== 'off' ? ` 也可以用 ${LOCAL_MOD_LABELS[localMod]} 代替 Mod。` : ''}
      </p>
      <div className="recorder-actions">
        <button type="button" className="button button-ghost button-small" onClick={() => setRecording((on) => !on)}>
          {recording ? '暂停录入' : '继续录入'}
        </button>
        <button type="button" className="button button-ghost button-small" onClick={insertMod}>
          插入 Mod
        </button>
        <button type="button" className="button button-ghost button-small" onClick={() => onChange([])}>
          清空
        </button>
      </div>
    </div>
  );
}
