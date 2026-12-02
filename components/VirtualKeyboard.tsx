'use client';

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  COMPACT_ROWS,
  FULL_ROWS,
  FUNCTION_ROW,
  KEYS,
  MOD_KEY_IDS,
  MOD_LABELS,
  type KeyDef,
  type ModKey,
} from '../lib/keys';
import { Icon } from './Icon';

interface VirtualKeyboardProps {
  modKey: ModKey;
  sticky: boolean;
  haptics: boolean;
  onKey: (keysym: number, code: string, down: boolean) => void;
  onText: () => void;
  onHide: () => void;
}

interface HeldKey {
  key: KeyDef;
  latched: KeyDef[];
}

const MOD_PLACEHOLDER = 'MetaLeft';

function useHaptics(enabled: boolean) {
  return () => {
    if (enabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(6);
    }
  };
}

export function VirtualKeyboard({ modKey, sticky, haptics, onKey, onText, onHide }: VirtualKeyboardProps) {
  const [latched, setLatched] = useState<KeyDef[]>([]);
  const [heldIds, setHeldIds] = useState<Set<string>>(new Set());
  const [fn, setFn] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const [full, setFull] = useState(false);
  const latchedRef = useRef<KeyDef[]>([]);
  const heldRef = useRef(new Map<number, HeldKey>());
  const onKeyRef = useRef(onKey);
  onKeyRef.current = onKey;
  const haptic = useHaptics(haptics);

  const resolveKey = (keyId: string): KeyDef => {
    const actualId = keyId === MOD_PLACEHOLDER ? MOD_KEY_IDS[modKey] : keyId;
    const key = KEYS[actualId];
    if (keyId !== MOD_PLACEHOLDER) return key;
    return {
      ...key,
      id: key.id,
      label: 'Mod',
      sublabel: MOD_LABELS[modKey],
    };
  };

  const send = (key: KeyDef, down: boolean) => onKeyRef.current(key.keysym, key.code, down);

  const setLatchedKeys = (keys: KeyDef[]) => {
    latchedRef.current = keys;
    setLatched(keys);
  };

  const markHeld = (id: string, down: boolean) => {
    setHeldIds((current) => {
      const next = new Set(current);
      if (down) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, key: KeyDef) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    haptic();

    if (key.modifier) {
      if (sticky) {
        const already = latchedRef.current.some((item) => item.id === key.id);
        setLatchedKeys(
          already
            ? latchedRef.current.filter((item) => item.id !== key.id)
            : [...latchedRef.current, key],
        );
      } else {
        send(key, true);
        heldRef.current.set(event.pointerId, { key, latched: [] });
        markHeld(key.id, true);
      }
      return;
    }

    const chord = latchedRef.current;
    for (const modifier of chord) send(modifier, true);
    send(key, true);
    if (chord.length) setLatchedKeys([]);
    heldRef.current.set(event.pointerId, { key, latched: chord });
    markHeld(key.id, true);
  };

  const releasePointer = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const held = heldRef.current.get(event.pointerId);
    if (!held) return;
    heldRef.current.delete(event.pointerId);
    send(held.key, false);
    for (const modifier of [...held.latched].reverse()) send(modifier, false);
    markHeld(held.key.id, false);
  };

  const releaseAll = () => {
    for (const held of heldRef.current.values()) {
      send(held.key, false);
      for (const modifier of [...held.latched].reverse()) send(modifier, false);
    }
    heldRef.current.clear();
    setLatchedKeys([]);
    setHeldIds(new Set());
  };

  const releaseRef = useRef(releaseAll);
  releaseRef.current = releaseAll;

  useEffect(() => {
    const onBlur = () => releaseRef.current();
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') releaseRef.current();
    };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      releaseRef.current();
    };
  }, []);

  const rows = full ? FULL_ROWS : COMPACT_ROWS;
  const boardClass = `vk-board${full ? ' is-full' : ''}${fn || full || symbols ? ' is-wide' : ''}`;

  const renderKey = (keyId: string, index: number) => {
    const key = resolveKey(keyId);
    const active = Boolean(key.modifier && latched.some((item) => item.id === key.id)) || heldIds.has(key.id);
    return (
      <button
        key={`${index}-${keyId}`}
        type="button"
        tabIndex={-1}
        className={`vk-key${active ? ' is-active' : ''}${key.modifier ? ' is-modifier' : ''}`}
        style={{ flexGrow: key.width ?? 1 }}
        aria-label={key.sublabel ? `${key.label} (${key.sublabel})` : key.label}
        aria-pressed={active || undefined}
        onPointerDown={(event) => onPointerDown(event, key)}
        onPointerUp={releasePointer}
        onPointerCancel={releasePointer}
        onContextMenu={(event) => event.preventDefault()}
      >
        <span>{key.label}</span>
        {key.sublabel ? <small>{key.sublabel}</small> : null}
      </button>
    );
  };

  return (
    <section className="virtual-keyboard" aria-label="虚拟 PC 键盘">
      <header className="vk-head" onPointerDown={(event) => event.preventDefault()}>
        <div className="vk-grab" />
        <div className="vk-title">
          <strong>DLink 键盘</strong>
          <span>
            Mod = {MOD_LABELS[modKey]} · {sticky ? '粘滞修饰键' : '按住修饰键'}
          </span>
        </div>
        <div className="vk-toggles">
          <button type="button" tabIndex={-1} className={fn ? 'is-on' : ''} onClick={() => setFn((value) => !value)}>
            F1–12
          </button>
          <button type="button" tabIndex={-1} className={symbols ? 'is-on' : ''} onClick={() => setSymbols((value) => !value)}>
            符号
          </button>
          <button type="button" tabIndex={-1} className={full ? 'is-on' : ''} onClick={() => setFull((value) => !value)}>
            全键
          </button>
          <button type="button" tabIndex={-1} className="vk-text" onClick={onText}>
            <Icon name="text" size={15} /> 文本
          </button>
          <button type="button" tabIndex={-1} className="vk-close" onClick={onHide} aria-label="收起键盘">
            <Icon name="chevron-down" size={17} />
          </button>
        </div>
      </header>

      <div className={`vk-scroll ${boardClass}`}>
        {fn ? <div className="vk-row vk-row-fn">{FUNCTION_ROW.map(renderKey)}</div> : null}
        {symbols ? (
          <div className="vk-row vk-row-symbols">
            {['Minus', 'Equal', 'Backquote', 'BracketLeft', 'BracketRight', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash'].map(renderKey)}
          </div>
        ) : null}
        {rows.map((row, rowIndex) => (
          <div className="vk-row" key={`${full}-${rowIndex}`}>
            {row.map(renderKey)}
          </div>
        ))}
      </div>
      <p className="vk-hint">
        粘滞模式：点按 Mod / Ctrl / Shift，再按目标键。物理键盘与 niri 快捷键仍可用。
      </p>
    </section>
  );
}
