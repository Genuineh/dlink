import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './style.css';

export const metadata: Metadata = {
  title: 'DLink · 本机 VNC 控制台',
  description: 'Tauri + noVNC 多屏 VNC 客户端，证书固定加密，支持 niri Mod 键与移动端 PC 键盘。',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#070a0c',
  colorScheme: 'dark',
};

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
