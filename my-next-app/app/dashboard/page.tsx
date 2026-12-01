'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AppFrame from '@/components/layout/AppFrame';
import { useAuth } from '@/hooks/useAuth';
import api, { getApiErrorMessage, goalsRead } from '@/lib/api';
import type { Goal, Task } from '@/lib/types';
import { formatNumber } from '@/lib/numbers';
import { formatTaskTime } from '@/lib/utils';
import { formatPlanningDate } from '@/lib/planning-date';
import { usePlanningDate } from '@/hooks/usePlanningDate';

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const dateKey = usePlanningDate();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    if (!user) return;
    const controller = new AbortController();
    Promise.all([goalsRead.get(), api.get<Task[]>('/tasks', { params: { date: dateKey }, signal: controller.signal })])
      .then(([goals, { data }]) => {
        if (!controller.signal.aborted) {
          setGoals(goals);
          setTasks(data);
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(getApiErrorMessage(error, 'Không thể tải tổng quan.'));
      })
      .finally(() => { if (!controller.signal.aborted) setPending(false); });
    return () => controller.abort();
  }, [user, loading, router, dateKey]);

  if (loading || !user) return <p className="loading-state" role="status">Đang tải tổng quan…</p>;

  const completed = tasks.filter(task => task.completed).length;
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  const firstName = user.name?.trim().split(/\s+/).at(-1) || 'bạn';
  const nextGoals = goals.filter(goal => goal.status === 'active' && goal.deadline >= dateKey).slice(0, 4);
  const metrics = [
    { label: 'Việc hôm nay', value: tasks.length, icon: 'fa-list-check' },
    { label: 'Mục tiêu tháng', value: goals.filter(goal => goal.period === 'monthly').length, icon: 'fa-calendar' },
    { label: 'Mục tiêu năm', value: goals.filter(goal => goal.period === 'yearly').length, icon: 'fa-bullseye' },
  ];

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace overview-workspace">
        <header className="overview-banner panel">
          <div className="overview-copy">
            <p className="date-stamp"><i className="fa-regular fa-calendar" aria-hidden="true" /> {formatPlanningDate(dateKey)}</p>
            <h1>Chào {firstName}</h1>
            <p>{pending ? 'Đang tải công việc hôm nay…' : error ? 'Bạn vẫn có thể mở lịch để xem công việc.' : tasks.length ? `Đã hoàn thành ${formatNumber(completed)} trong ${formatNumber(tasks.length)} công việc hôm nay.` : 'Hôm nay chưa có công việc nào trong lịch.'}</p>
            <Link className="action primary" href="/day"><i className="fa-solid fa-sun" aria-hidden="true" /> Mở không gian hôm nay</Link>
          </div>
          <div className="overview-progress">
            <div className="progress-ring" style={{ background: `conic-gradient(var(--primary) ${progress}%, var(--track) 0)` }}>
              <strong>{pending || error ? '—' : progress + '%'}</strong>
            </div>
            <span>Tiến độ hôm nay</span>
          </div>
        </header>
        {error && <p className="status" role="alert">{error}</p>}
        <div className="metric-grid overview-metrics" aria-label="Chỉ số tổng quan">
          {metrics.map(({ label, value, icon }) => (
            <div className="panel metric" key={label}>
              <span className="metric-icon"><i className={'fa-solid ' + icon} aria-hidden="true" /></span>
              <div><span>{label}</span><strong>{pending || error ? '—' : formatNumber(value)}</strong></div>
            </div>
          ))}
        </div>
        <div className="split-grid dashboard-sections">
          <section className="panel">
            <div className="section-heading"><h2>Công việc hôm nay</h2><Link className="text-link" href="/calendar">Xem lịch</Link></div>
            {pending ? <p className="empty" role="status">Đang tải công việc…</p> : !error && (
              tasks.length ? (
                <ul className="record-list">
                  {tasks.map(task => (
                    <li className="record overview-task" key={task._id ?? task.start}>
                      <span className={'task-indicator' + (task.completed ? ' done' : '')}>
                        <i className={task.completed ? 'fa-solid fa-check' : 'fa-regular fa-clock'} aria-hidden="true" />
                      </span>
                      <div className="record-body"><strong>{task.name}</strong><small>{task.completed ? 'Đã hoàn thành' : 'Chưa hoàn thành'}</small></div>
                      <time>{formatTaskTime(task.start)}</time>
                    </li>
                  ))}
                </ul>
              ) : <p className="empty">Chưa có công việc hôm nay.</p>
            )}
          </section>
          <section className="panel">
            <div className="section-heading"><h2>Mục tiêu sắp tới</h2><Link className="text-link" href="/goals">Xem mục tiêu</Link></div>
            {pending ? <p className="empty" role="status">Đang tải mục tiêu…</p> : !error && (
              nextGoals.length ? (
                <ul className="record-list">
                  {nextGoals.map(goal => {
                    const value = goal.entries.reduce((sum, entry) => sum + entry.amount, 0);
                    const percent = Math.round(Math.min(100, value / goal.target * 100));
                    return (
                      <li className="dashboard-goal" key={goal._id}>
                        <div className="goal-progress-label"><strong>{goal.name}</strong><span>{percent}%</span></div>
                        <progress className="goal-track" value={percent} max={100} aria-label={goal.name} />
                        <small className="muted">Hạn {goal.deadline.split('-').reverse().join('/')}</small>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="empty">Chưa có mục tiêu sắp tới.</p>
            )}
          </section>
        </div>
      </main>
    </AppFrame>
  );
}

