'use client';

import { useEffect, useState } from 'react';
import { addPlanningDays, getPlanningDate } from '@/lib/planning-date';

export function usePlanningDate() {
  const [today, setToday] = useState(getPlanningDate);

  useEffect(() => {
    let timer: number;
    function schedule() {
      window.clearTimeout(timer);
      const now = new Date();
      const currentDate = getPlanningDate(now);
      setToday(currentDate);
      const midnight = Date.parse(addPlanningDays(currentDate, 1) + 'T00:00:00+07:00');
      timer = window.setTimeout(schedule, midnight - now.getTime() + 25);
    }

    schedule();
    window.addEventListener('focus', schedule);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', schedule);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, []);

  return today;
}
