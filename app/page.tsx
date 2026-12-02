'use client';

import dynamic from 'next/dynamic';
import { LogoMark } from '../components/Icon';

const ClientApp = dynamic(() => import('../components/App'), {
  ssr: false,
  loading: () => (
    <div className="boot">
      <LogoMark size={54} />
      <div className="boot-bar">
        <span />
      </div>
      <p>正在加载本地配置…</p>
    </div>
  ),
});

export default function Page() {
  return <ClientApp />;
}
