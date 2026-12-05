'use client';

import { shortcutLabel, type Shortcut } from '../lib/keys';
import { Icon } from './Icon';

export function ShortcutChip({
  shortcut,
  onSend,
  compact = false,
}: {
  shortcut: Shortcut;
  onSend: (shortcut: Shortcut) => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      className={`shortcut-chip${compact ? ' is-compact' : ''}`}
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => onSend(shortcut)}
      title={`${shortcut.label} · ${shortcutLabel(shortcut.keys)}`}
    >
      <span>{shortcut.label}</span>
      <kbd>{shortcutLabel(shortcut.keys)}</kbd>
    </button>
  );
}

export function ShortcutBar({
  shortcuts,
  onSend,
  onAll,
}: {
  shortcuts: Shortcut[];
  onSend: (shortcut: Shortcut) => void;
  onAll: () => void;
}) {
  return (
    <div className="shortcut-bar" aria-label="niri 快捷键">
      <span className="shortcut-bar-label">
        <Icon name="command" size={14} /> niri
      </span>
      <div className="shortcut-scroll">
        {shortcuts.map((shortcut) => (
          <ShortcutChip key={shortcut.id} shortcut={shortcut} onSend={onSend} compact />
        ))}
      </div>
      <button type="button" className="shortcut-all" onClick={onAll} onPointerDown={(event) => event.preventDefault()}>
        全部
      </button>
    </div>
  );
}
