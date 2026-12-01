import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { getApiErrorMessage, statisticsApi } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';
import { usePlanningDate } from './usePlanningDate';

interface Streak {
  current: number;
  longest: number;
  lastDate: string | null;
}

interface UserStats {
  completedTasks: number;
  taskStreak: Streak;
  checkInStreak: Streak;
  totalFocusHours: number;
  goalsAchieved: number;
}

export function useStatistics(enabled: boolean) {
  const today = usePlanningDate();
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkInLoading, setCheckInLoading] = useState(false);
  const [lastCheckIn, setLastCheckIn] = useState<string | null>(null);

  const fetchStats = useCallback(async (signal?: AbortSignal) => {
    try {
      setLoading(true);
      const data = await statisticsApi.getUserStats(signal);
      if (!signal?.aborted) setStats(data);
    } catch {
      if (!signal?.aborted) toast.error('Không thể tải thống kê');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  async function checkIn() {
    try {
      setCheckInLoading(true);
      const result = await statisticsApi.checkIn();
      toast.success(`${result.message} Chuỗi điểm danh ${formatNumber(result.streak)} ngày.`);
      setLastCheckIn(result.date);
      await fetchStats();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Không thể điểm danh'));
      throw error;
    } finally {
      setCheckInLoading(false);
    }
  }

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void fetchStats(controller.signal);
    return () => controller.abort();
  }, [enabled, today, fetchStats]);

  return { stats, loading, checkInLoading, hasCheckedInToday: lastCheckIn === today || stats?.checkInStreak.lastDate === today, checkIn };
}
