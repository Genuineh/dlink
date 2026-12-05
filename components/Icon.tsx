import type { ReactNode } from 'react';

export type IconName =
  | 'arrow-left'
  | 'check'
  | 'chevron-down'
  | 'clipboard'
  | 'close'
  | 'command'
  | 'copy'
  | 'expand'
  | 'fit'
  | 'fullscreen'
  | 'grid'
  | 'keyboard'
  | 'link'
  | 'lock'
  | 'maximize'
  | 'minimize'
  | 'monitor'
  | 'more'
  | 'plus'
  | 'settings'
  | 'shield'
  | 'text'
  | 'trash'
  | 'upload'
  | 'wifi'
  | 'wifi-off'
  | 'zoom';

const paths: Record<IconName, ReactNode> = {
  'arrow-left': <><path d="M19 12H5" /><path d="m11 18-6-6 6-6" /></>,
  check: <path d="m5 13 4 4L19 7" />,
  'chevron-down': <path d="m6 9 6 6 6-6" />,
  clipboard: <><rect x="6" y="5" width="12" height="16" rx="2" /><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" /><path d="M9 11h6M9 15h4" /></>,
  close: <><path d="M6 6l12 12M18 6 6 18" /></>,
  command: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="m7 9 3 3-3 3M13 15h4" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  expand: <><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" /></>,
  fit: <><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" /><rect x="8" y="8" width="8" height="8" rx="1" /></>,
  fullscreen: <><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  keyboard: <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M8 17h8" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" /><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" /></>,
  lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" /></>,
  maximize: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M9 4v16" /></>,
  minimize: <><path d="M5 12h14" /></>,
  monitor: <><rect x="2" y="4" width="20" height="13" rx="2.5" /><path d="M8 21h8M12 17v4" /></>,
  more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  settings: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
  shield: <><path d="M12 3 5 6v5c0 4.6 2.9 7.8 7 9.4 4.1-1.6 7-4.8 7-9.4V6l-7-3Z" /><path d="m9 12 2 2 4-4" /></>,
  text: <><path d="M5 6h14M12 6v12M8 18h8" /></>,
  trash: <><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 13h8l1-13M10 11v5M14 11v5" /></>,
  upload: <><path d="M12 16V4M7 9l5-5 5 5M5 20h14" /></>,
  wifi: <><path d="M2 8.5a15 15 0 0 1 20 0M5 12a10.5 10.5 0 0 1 14 0M8.5 15.5a5.5 5.5 0 0 1 7 0" /><circle cx="12" cy="19" r="1" fill="currentColor" /></>,
  'wifi-off': <><path d="M2 8.5a15 15 0 0 1 6.4-3.1M15 5.6a15 15 0 0 1 7 2.9M5 12a10.5 10.5 0 0 1 3.2-2M15.8 10a10.5 10.5 0 0 1 3.2 2M8.5 15.5a5.5 5.5 0 0 1 7 0" /><circle cx="12" cy="19" r="1" fill="currentColor" /><path d="m3 3 18 18" /></>,
  zoom: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4M8 11h6M11 8v6" /></>,
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

export function LogoMark({ size = 38 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 48 48" fill="none">
      <rect x="1" y="1" width="46" height="46" rx="13" fill="#10171a" stroke="#26343a" />
      <rect x="8" y="13" width="22" height="16" rx="3" stroke="#68c8a5" strokeWidth="2" opacity=".55" />
      <rect x="15" y="21" width="25" height="17" rx="3" fill="#a9efd3" />
      <rect x="18" y="24" width="19" height="10" rx="1.6" fill="#0a1013" />
      <circle cx="38" cy="10" r="2" fill="#a9efd3" />
    </svg>
  );
}
