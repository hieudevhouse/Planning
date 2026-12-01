'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { reminderChangeEvent, remindersRead } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';
import { addPlanningDays, formatPlanningDate } from '@/lib/planning-date';
import type { DailyReminders } from '@/lib/types';
import { usePlanningDate } from '@/hooks/usePlanningDate';

export default function NotificationBell() {
  const today = usePlanningDate();
  const [reminders, setReminders] = useState<DailyReminders | null>(null);
  const [error, setError] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    let version = 0;
    function load(fresh = false) {
      if (fresh) remindersRead.invalidate();
      const request = ++version;
      void remindersRead.get().then(data => {
        if (!active || request !== version) return;
        if (!fresh && data.today !== today) {
          load(true);
          return;
        }
        setReminders(data);
        setError(false);
      }, () => {
        if (active && request === version) setError(true);
      });
    }
    function refresh() {
      if (!document.hidden) load();
    }
    load();
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    window.addEventListener(reminderChangeEvent, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(reminderChangeEvent, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [today]);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !details.current?.contains(event.target)) details.current?.removeAttribute('open');
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  const current = reminders;
  const day = current?.today ?? today;
  const tasks = current?.unfinished ?? [];
  const count = current ? Number(tasks.length > 0) + Number(!current.checkedIn) + Number(!current.plannedToday) + Number(current.needsTomorrowPlan) : 0;
  const overdue = tasks.filter(task => task.overdue).length;
  const close = () => details.current?.removeAttribute('open');
  const agenda = '/day?date=' + day;
  const tomorrow = '/day?date=' + addPlanningDays(day, 1);

  return (
    <details className="reminders" ref={details} onKeyDown={event => {
      if (event.key === 'Escape' && details.current?.open) {
        close();
        trigger.current?.focus();
      }
    }}>
      <summary className="bell-trigger" ref={trigger} aria-label={count ? 'Thông báo, ' + formatNumber(count) + ' lời nhắc' : 'Thông báo'}>
        <i className="fa-regular fa-bell" aria-hidden="true" />
        {count > 0 && <span aria-hidden="true" className="bell-count">{formatNumber(count)}</span>}
      </summary>
      <div className="bell-menu">
        <div className="bell-heading"><h2>Thông báo</h2><p>{formatPlanningDate(day)}</p></div>
        {error ? <p className="bell-state" role="status">Chưa tải được lời nhắc. Chuông sẽ tự thử lại.</p>
          : !current ? <p className="bell-state" role="status">Đang tải lời nhắc…</p>
          : count === 0 ? <p className="bell-state"><i className="fa-solid fa-circle-check" aria-hidden="true" /> Bạn đã xử lý hết lời nhắc.</p>
          : <ul className="bell-list">
            {tasks.length > 0 && <li><Link href={agenda} onClick={close}>
              <span className={'bell-item-icon' + (overdue ? ' overdue' : '')}><i className="fa-solid fa-list-check" aria-hidden="true" /></span>
              <span><strong>{formatNumber(tasks.length)} việc hôm nay chưa hoàn thành</strong>
                {overdue > 0 && <small className="bell-overdue">{formatNumber(overdue)} việc đã qua giờ dự kiến</small>}
                <small>{[...tasks.filter(task => task.overdue), ...tasks.filter(task => !task.overdue)].slice(0, 3).map(task => task.name).join(' · ')}{tasks.length > 3 && '…'}</small>
              </span>
            </Link></li>}
            {!current.checkedIn && <li><Link href="/profile#diem-danh" onClick={close}>
              <span className="bell-item-icon"><i className="fa-solid fa-calendar-check" aria-hidden="true" /></span>
              <span><strong>Bạn chưa điểm danh hôm nay</strong><small>Có thể điểm danh đến 23:59.</small></span>
            </Link></li>}
            {!current.plannedToday && <li><Link href={agenda} onClick={close}>
              <span className="bell-item-icon overdue"><i className="fa-solid fa-calendar-day" aria-hidden="true" /></span>
              <span><strong>Hôm nay chưa có kế hoạch</strong><small>Đã qua mốc chuẩn bị tối hôm qua.</small></span>
            </Link></li>}
            {current.needsTomorrowPlan && <li><Link href={tomorrow} onClick={close}>
              <span className="bell-item-icon"><i className="fa-solid fa-moon" aria-hidden="true" /></span>
              <span><strong>Ngày mai chưa có kế hoạch</strong><small>Thêm việc hoặc áp dụng nhóm công việc.</small></span>
            </Link></li>}
          </ul>}
      </div>
    </details>
  );
}
