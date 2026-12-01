'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import DashboardView from '../dashboard/DashboardView';
import AppFrame from '@/components/layout/AppFrame';
import { useAuth } from '@/hooks/useAuth';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [user, loading, router]);

  if (loading || !user) return <p className="loading-state" role="status">Đang tải ứng dụng…</p>;

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace"><DashboardView key={user.id} /></main>
    </AppFrame>
  );
}

