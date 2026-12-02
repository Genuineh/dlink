'use client';

import { useEffect } from 'react';
import { Icon } from './Icon';

export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2600);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);
  return (
    <div className="toast" role="status">
      <Icon name="check" size={16} />
      <span>{message}</span>
    </div>
  );
}
