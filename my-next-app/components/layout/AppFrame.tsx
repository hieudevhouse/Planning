'use client';

import type { CSSProperties, ReactNode } from 'react';
import Image from 'next/image';
import { usePlanningDate } from '@/hooks/usePlanningDate';
import { getWorkspaceScene } from '@/lib/workspace-scene';
import Header from './Header';

export default function AppFrame({ children, sceneDate }: { children: ReactNode; sceneDate?: string }) {
  const today = usePlanningDate();
  const scene = getWorkspaceScene(sceneDate ?? today);
  const colors = { '--day-accent': scene.accent, '--day-surface': scene.surface } as CSSProperties;

  return (
    <div className="app-frame">
      <a className="skip-link" href="#main-content">Đến nội dung chính</a>
      <Header />
      <div className="app-content" style={colors}>
        <div className="workspace-backdrop" aria-hidden="true">
          <Image src={`/day-scenes/${scene.file}.webp`} alt="" fill priority unoptimized />
        </div>
        {children}
      </div>
    </div>
  );
}
