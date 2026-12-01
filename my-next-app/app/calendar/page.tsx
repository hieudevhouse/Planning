'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppFrame from '@/components/layout/AppFrame';
import PageHeading from '@/components/layout/PageHeading';
import PeriodPicker from '@/components/layout/PeriodPicker';
import CalendarView from '@/components/calendar/CalendarView';
import CalendarYearView from '@/components/calendar/CalendarYearView';
import DayTimelineModal from '@/components/calendar/DayTimelineModal';
import AddTaskModal from '@/components/task/AddTaskModal';
import TaskDetailModal from '@/components/task/TaskDetailModal';
import { useTasks } from '@/hooks/useTasks';
import { useAuth } from '@/hooks/useAuth';
import { usePlanningDate } from '@/hooks/usePlanningDate';
import type { Task } from '@/lib/types';
import { formatNumber } from '@/lib/numbers';
import { formatTaskTime, getOpenTaskSlots } from '@/lib/utils';
import { formatPlanningDate, planningDateKey, splitPlanningDate, type PlanningPeriod } from '@/lib/planning-date';

type TaskReference = { date: string; index: number };
type TaskEditor = { date: string; task?: Task; index?: number; start?: number };

export default function CalendarPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const todayKey = usePlanningDate();
  const today = splitPlanningDate(todayKey);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const date = selectedDate ?? todayKey;
  const [period, setPeriod] = useState<PlanningPeriod>('month');
  const selected = splitPlanningDate(date);
  const { tasks, loading, error, addTask, updateTask, deleteTask, toggleComplete, refresh } =
    useTasks(Boolean(user) && period !== 'year', selected.year, selected.month);

  const [timelineOpen, setTimelineOpen] = useState(false);
  const [detail, setDetail] = useState<TaskReference | null>(null);
  const [editor, setEditor] = useState<TaskEditor | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [user, authLoading, router]);

  if (authLoading || !user) return <p className="loading-state" role="status">Đang tải lịch…</p>;

  const daily = tasks[date] ?? [];
  const agenda = daily.map((task, index) => ({ task, index })).sort((a, b) => a.task.start - b.task.start);
  const completed = daily.filter(task => task.completed).length;
  const openSlots = getOpenTaskSlots(daily);
  const nextSlot = openSlots.find(start => start >= 9) ?? openSlots[0];
  const groups = Array.from(new Set(Object.values(tasks).flat().flatMap(task => task.group ? [task.group] : [])));
  const detailTask = detail ? tasks[detail.date]?.[detail.index] : undefined;

  function openDay(key: string) {
    setSelectedDate(key === todayKey ? null : key);
    setPeriod('day');
  }

  async function saveTask(task: Task, scheduledDate?: string) {
    if (!editor || !scheduledDate) return;
    if (editor.index !== undefined) await updateTask(editor.date, editor.index, { ...task, date: scheduledDate });
    else await addTask(scheduledDate, task);
    if (scheduledDate !== date) {
      setTimelineOpen(false);
      openDay(scheduledDate);
    }
    setEditor(null);
  }

  async function changeTask(action: 'complete' | 'delete') {
    if (!detail) return;
    try {
      if (action === 'complete') await toggleComplete(detail.date, detail.index);
      else await deleteTask(detail.date, detail.index);
      setDetail(null);
    } catch {
      // useTasks displays the API error.
    }
  }

  const agendaPanel = (
    <section className="panel agenda" aria-labelledby="agenda-title">
      <div className="section-heading">
        <h2 id="agenda-title">{date === todayKey ? 'Công việc hôm nay' : 'Công việc trong ngày'}</h2>
        <span className="tag">{formatNumber(completed)}/{formatNumber(daily.length)} hoàn thành</span>
      </div>
      <p className="muted agenda-date">{formatPlanningDate(date)}</p>
      {daily.length > 0 && <progress className="goal-track" max={daily.length} value={completed} aria-label="Tiến độ trong ngày" />}
      {agenda.length > 0 ? (
        <ul className="record-list agenda-list">
          {agenda.slice(0, period === 'month' ? 4 : agenda.length).map(({ task, index }) => (
            <li key={task._id ?? index}>
              <button type="button" className="agenda-task" onClick={() => setDetail({ date, index })}>
                <time>{formatTaskTime(task.start)}</time>
                <span><strong>{task.name}</strong><small>{task.group ? task.group + ' · ' : ''}{task.completed ? 'Đã hoàn thành' : 'Chưa hoàn thành'}</small></span>
                {task.completed && <i className="fa-solid fa-check success" aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="empty">Ngày này chưa có công việc.</p>}
      <div className="actions">
        <button className="action primary" onClick={() => setEditor({ date, start: nextSlot })}><i className="fa-solid fa-plus" aria-hidden="true" /> Thêm công việc</button>
        {period === 'month' ? <button className="action quiet" onClick={() => openDay(date)}>Xem ngày này</button>
          : <button className="action quiet" onClick={() => setTimelineOpen(true)}>Xem khung giờ</button>}
      </div>
    </section>
  );

  return (
    <AppFrame>
      <main id="main-content" tabIndex={-1} className="workspace stack">
        <PageHeading title="Lịch công việc" description="Xem lại kế hoạch và tiến độ theo ngày, tháng hoặc năm." actions={
          <button className="action" onClick={() => openDay(todayKey)}><i className="fa-regular fa-calendar" aria-hidden="true" /> Hôm nay</button>
        } />
        <PeriodPicker date={date} period={period} onDateChange={setSelectedDate} onPeriodChange={setPeriod} />
        {period === 'year' ? (
          <CalendarYearView year={selected.year} onMonthClick={month => {
            setSelectedDate(planningDateKey(selected.year, month));
            setPeriod('month');
          }} />
        ) : loading ? <p className="panel empty" role="status">Đang tải công việc…</p>
          : error ? <p className="status" role="alert">{error} <button className="text-link" onClick={refresh}>Thử lại</button></p>
          : period === 'month' ? (
            <div className="calendar-workbench">
              {agendaPanel}
              <CalendarView tasks={tasks} currentMonth={selected} today={today}
                onDayClick={(day, month, year) => openDay(planningDateKey(year, month, day))} />
            </div>
          ) : agendaPanel}
      </main>

      {timelineOpen && (
        <DayTimelineModal date={selected} tasks={daily} onClose={() => setTimelineOpen(false)}
          onAddTask={start => setEditor({ date, start })} onTaskClick={(index, dateKey) => setDetail({ date: dateKey, index })} />
      )}
      {editor && (
        <AddTaskModal date={editor.date} task={editor.task} initialStartTime={editor.start}
          groups={groups} onClose={() => setEditor(null)} onSave={saveTask} />
      )}
      {detail && detailTask && (
        <TaskDetailModal task={detailTask} date={detail.date} onClose={() => setDetail(null)}
          onToggleComplete={() => void changeTask('complete')} onDelete={() => void changeTask('delete')}
          onEdit={() => {
            setEditor({ ...detail, task: detailTask });
            setDetail(null);
          }} />
      )}
    </AppFrame>
  );
}

