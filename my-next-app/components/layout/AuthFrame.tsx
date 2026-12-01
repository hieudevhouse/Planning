import type { ReactNode } from 'react';
import Image from 'next/image';
import Brand from './Brand';
import PageHeading from './PageHeading';

export default function AuthFrame({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main className="workspace auth-shell">
      <div className="auth-content">
        <Brand />
        <div className="panel auth-panel">
          <PageHeading title={title} description={description} />
          {children}
        </div>
      </div>
      <div className="auth-visual">
        <Image src="/planning-studio.webp" alt="" fill unoptimized />
      </div>
    </main>
  );
}
