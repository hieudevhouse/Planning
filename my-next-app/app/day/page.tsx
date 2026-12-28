'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import DailyNotebook from '@/components/day/DailyNotebook';
import AppFrame from '@/components/layout/AppFrame';
import AddTaskModal from '@/components/task/AddTaskModal';
import CopyPreviousTasksModal from '@/components/task/CopyPreviousTasksModal';
import TaskDetailModal from '@/components/task/TaskDetailModal';
import TaskGroupEditor from '@/components/task/TaskGroupEditor';
import { useAuth } from '@/hooks/useAuth';
import { usePlanningDate } from '@/hooks/usePlanningDate';
import { getApiErrorMessage, taskApi, type ApiTask } from '@/lib/api';
import { formatNumber } from '@/lib/numbers';
import { addPlanningDays, formatPlanningDate } from '@/lib/planning-date';
import type { ScheduleResult, Task, TaskGroup } from '@/lib/types';
import { formatTaskTime, getOpenTaskSlots } from '@/lib/utils';
import { getWorkspaceScene } from '@/lib/workspace-scene';
import './day.css';

const priorities = { low: 'Ưu tiên thấp', medium: 'Ưu tiên vừa', high: 'Ưu tiên cao' };
type Editor = { date: string; task?: ApiTask };

export default function DayPage() {
  return <Suspense fallback={<p className="loading-state" role="status">Đang mở không gian làm việc…</p>}><DailyWorkspace /></Suspense>;
}

function DailyWorkspace() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const today = usePlanningDate();
  const tomorrow = addPlanningDays(today, 1);
  const queryDate = useSearchParams()?.get('date');
  const parsedDate = queryDate && /^\d{4}-\d{2}-\d{2}$/.test(queryDate) ? new Date(queryDate + 'T00:00:00Z') : null;
  const activeDate = parsedDate && Number.isFinite(parsedDate.valueOf()) && parsedDate.toISOString().slice(0, 10) === queryDate
    ? parsedDate.toISOString().slice(0, 10) : today;
  const planningTomorrow = activeDate === tomorrow;
  const [schedule, setSchedule] = useState<ApiTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [detail, setDetail] = useState<ApiTask | null>(null);
  const [mutating, setMutating] = useState(false);
  const [groupChoice, setGroupChoice] = useState('');
  const [templates, setTemplates] = useState<TaskGroup[]>([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState('');
  const [groupEditor, setGroupEditor] = useState<{ group?: TaskGroup } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const readVersion = useRef(0);

  const loadSchedule = useCallback(async (signal?: AbortSignal) => {
    const version = ++readVersion.current;
    setLoading(true);
    setError('');
    try {
      const { tasks, applied } = activeDate === today
        ? await taskApi.today(signal)
        : { tasks: await taskApi.getAll({ date: activeDate }, signal), applied: undefined };
      if (version === readVersion.current && !signal?.aborted) {
        setSchedule(tasks);
        if (applied) setNotice('Đã tự thêm nhóm “' + applied + '” vào lịch hôm nay.');
      }
    } catch (error) {
      if (version === readVersion.current && !signal?.aborted) setError(getApiErrorMessage(error, 'Không thể tải công việc.'));
    } finally {
      if (version === readVersion.current && !signal?.aborted) setLoading(false);
    }
  }, [activeDate, today]);

  const loadTemplates = useCallback(async (signal?: AbortSignal) => {
    setGroupsLoading(true);
    setGroupsError('');
    try {
      const data = await taskApi.listGroups(signal);
      if (!signal?.aborted) setTemplates(data);
    } catch (error) {
      if (!signal?.aborted) setGroupsError(getApiErrorMessage(error, 'Không thể tải nhóm công việc.'));
    } finally {
      if (!signal?.aborted) setGroupsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
    if (!user) return;
    const controller = new AbortController();
    void loadSchedule(controller.signal);
    return () => controller.abort();
  }, [authLoading, user, router, loadSchedule]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    void loadTemplates(controller.signal);
    return () => controller.abort();
  }, [user, loadTemplates]);

  if (authLoading || !user) return <p className="loading-state" role="status">Đang mở không gian làm việc…</p>;

  const scene = getWorkspaceScene(activeDate);
  const tasks = schedule.filter(task => task.date === activeDate).sort((a, b) => a.start - b.start);
  const completed = tasks.filter(task => task.completed).length;
  const groupLabels = Array.from(new Set([...templates.map(group => group.name), ...schedule.map(task => task.group ?? '').filter(Boolean)]));
  const defaultGroup = templates.find(group => group.isDefault);
  const selectedGroup = templates.find(group => group._id === groupChoice) ?? defaultGroup;
  const visibleResult = result?.date === activeDate ? result : null;
  const availableStarts = getOpenTaskSlots(tasks);
  const suggestedStart = availableStarts.find(start => start >= 9) ?? availableStarts[0];
  const busy = loading || mutating;

  function selectDay(date: string) {
    if (date !== activeDate) router.replace(date === today ? '/day' : '/day?date=' + date, { scroll: false });
    setNotice('');
  }

  async function refreshAfterScheduling(outcome: ScheduleResult) {
    setResult(outcome);
    selectDay(outcome.date);
    if (outcome.date === activeDate) await loadSchedule();
  }

  async function toggleDefault() {
    if (!selectedGroup || busy) return;
    setMutating(true);
    setGroupsError('');
    try {
      const id = selectedGroup.isDefault ? null : selectedGroup._id;
      setTemplates(await taskApi.setDefaultGroup(id));
      setGroupChoice(selectedGroup._id);
      setNotice(id ? 'Đã chọn “' + selectedGroup.name + '” làm nhóm mặc định.' : 'Đã tắt tự động thêm nhóm.');
      if (id && activeDate === today && !tasks.length) await loadSchedule();
    } catch (error) {
      setGroupsError(getApiErrorMessage(error, 'Không lưu được nhóm mặc định.'));
    } finally {
      setMutating(false);
    }
  }

  async function saveTask({ name, start, duration, priority, note, group }: Task, date?: string) {
    if (!editor || !date) return;
    const fields = { name, start, duration, priority, note, group, date };
    const saved = editor.task ? await taskApi.update(editor.task._id, fields) : await taskApi.create(fields);
    setSchedule(current => [...current.filter(task => task._id !== saved._id), saved]);
    setEditor(null);
    selectDay(saved.date);
    setNotice(editor.task ? 'Đã cập nhật công việc.' : 'Đã thêm công việc.');
  }

  async function changeTask(action: 'toggle' | 'delete') {
    if (!detail || mutating) return;
    setMutating(true);
    setError('');
    setNotice('');
    try {
      if (action === 'toggle') {
        const updated = await taskApi.toggleComplete(detail._id);
        setSchedule(current => current.map(task => task._id === updated._id ? updated : task));
      } else {
        await taskApi.delete(detail._id);
        setSchedule(current => current.filter(task => task._id !== detail._id));
      }
      setDetail(null);
    } catch (error) {
      setDetail(null);
      setError(getApiErrorMessage(error, 'Không thể cập nhật công việc.'));
    } finally {
      setMutating(false);
    }
  }

  async function applyGroup() {
    if (!selectedGroup || busy) return;
    setMutating(true);
    setError('');
    setNotice('');
    setResult(null);
    try {
      await refreshAfterScheduling(await taskApi.applyGroup(selectedGroup._id, activeDate));
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể áp dụng nhóm việc. Bạn có thể thử lại.'));
    } finally {
      setMutating(false);
    }
  }

  return (
    <AppFrame sceneDate={activeDate}>
      <main id="main-content" tabIndex={-1} className="workspace day-workspace">
        <header className="day-hero">
          <div className="day-hero-body">
            <div className="day-date-controls">
              <div className="segmented day-switch" aria-label="Chọn ngày làm việc">
                <button aria-pressed={activeDate === today} disabled={mutating} onClick={() => selectDay(today)}>Hôm nay</button>
                <button aria-pressed={planningTomorrow} disabled={mutating} onClick={() => selectDay(tomorrow)}>Ngày mai</button>
              </div>
              <label className="field day-date-picker">Ngày kế hoạch
                <input className="control" type="date" value={activeDate} min="1900-01-01" max="9999-12-31" disabled={mutating} onChange={event => {
                  if (event.target.value && event.target.validity.valid) selectDay(event.target.value);
                }} />
              </label>
            </div>
            <div>
              <p className="day-date"><i className="fa-regular fa-calendar" aria-hidden="true" /> {formatPlanningDate(activeDate)}</p>
              <h1>{planningTomorrow ? 'Kế hoạch ngày mai' : activeDate === today ? 'Không gian hôm nay' : 'Kế hoạch trong ngày'}</h1>
              <p className="day-hours">00:00 – 23:59 · Giờ Việt Nam</p>
            </div>
            <div className="actions">
              <button className="action day-primary" disabled={busy} onClick={() => { setNotice(''); setEditor({ date: activeDate }); }}>
                <i className="fa-solid fa-plus" aria-hidden="true" /> Thêm công việc
              </button>
              <a className="action day-notebook-link" href="#ghi-chu"><i className="fa-regular fa-pen-to-square" aria-hidden="true" /> Ghi chú</a>
            </div>
          </div>
          <p className="day-scene"><i className="fa-solid fa-image" aria-hidden="true" /> {scene.name}</p>
        </header>

        {error && <p className="status" role="alert">{error} <button type="button" className="text-link" onClick={() => void loadSchedule()}>Tải lại lịch</button></p>}
        {notice && <p className="day-notice" role="status">{notice}</p>}
        {visibleResult && (
          <div className="day-notice" role="status">
            <p>Đã thêm {formatNumber(visibleResult.copied.length)} việc. Đã có {formatNumber(visibleResult.existing.length)}. Trùng giờ {formatNumber(visibleResult.conflicts.length)}.</p>
            {visibleResult.conflicts.length > 0 && <p>Việc trùng giờ · {visibleResult.conflicts.join(', ')}</p>}
          </div>
        )}

        <div className="day-columns">
          <section className="panel day-agenda" aria-labelledby="day-agenda-title">
            <div className="section-heading">
              <h2 id="day-agenda-title">{planningTomorrow ? 'Việc đã lên lịch' : 'Công việc trong ngày'}</h2>
              {!loading && <span className="tag">{formatNumber(completed)}/{formatNumber(tasks.length)} hoàn thành</span>}
            </div>
            {tasks.length > 0 && <progress className="goal-track day-track" value={completed} max={tasks.length} aria-label="Tiến độ công việc" />}
            {loading ? <p className="empty" role="status">Đang tải công việc…</p> : tasks.length ? (
              <ul className="record-list">
                {tasks.map(task => (
                  <li key={task._id} className="day-task">
                    <time>{formatTaskTime(task.start)}<small>{formatTaskTime(task.start + task.duration)}</small></time>
                    <button className="day-task-name" onClick={() => setDetail(task)}>
                      <strong>{task.name}</strong>
                      <small>{task.group ? task.group + ' · ' : ''}{priorities[task.priority]}{task.completed ? ' · Đã xong' : ''}</small>
                    </button>
                    <span className={'task-indicator' + (task.completed ? ' done' : '')} aria-hidden="true">
                      <i className={task.completed ? 'fa-solid fa-check' : 'fa-regular fa-circle'} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="empty">{error ? 'Lịch chưa tải được.' : 'Ngày này chưa có công việc.'}</p>}
          </section>

          <aside className="panel day-plan" aria-labelledby="day-plan-title">
            <span className="day-moon" aria-hidden="true"><i className="fa-solid fa-moon" /></span>
            <h2 id="day-plan-title">Lập kế hoạch</h2>
            <div className="day-copy">
              <h3>Nhóm công việc</h3>
              <p className="day-default">
                <strong>{defaultGroup ? 'Mặc định · ' + defaultGroup.name : 'Chưa chọn nhóm mặc định'}</strong>
                Khi mở ngày hôm nay, nhóm mặc định sẽ tự thêm nếu lịch còn trống.
              </p>
              {groupsError && <p className="status" role="alert">{groupsError} <button className="text-link" onClick={() => void loadTemplates()}>Thử lại</button></p>}
              {templates.length > 0 ? (
                <>
                  <label className="field">Chọn nhóm công việc
                    <select className="control" value={selectedGroup?._id ?? ''} onChange={event => setGroupChoice(event.target.value)} disabled={busy}>
                      {!defaultGroup && <option value="">Chọn nhóm việc</option>}
                      {templates.map(group => <option key={group._id} value={group._id}>{group.name} · {formatNumber(group.tasks.length)} việc{group.isDefault ? ' · Mặc định' : ''}</option>)}
                    </select>
                  </label>
                  {selectedGroup && <button className="text-link day-default-toggle" disabled={busy} onClick={toggleDefault}>
                    {selectedGroup.isDefault ? 'Tắt tự động thêm nhóm' : 'Đặt làm mặc định'}
                  </button>}
                  {selectedGroup && <details className="day-group-preview">
                    <summary>Xem các việc trong nhóm</summary>
                    <ul className="record-list">{selectedGroup.tasks.map(task => (
                      <li className="record" key={task._id}><span>{task.name}</span><time>{formatTaskTime(task.start)}</time></li>
                    ))}</ul>
                  </details>}
                  <div className="actions">
                    <button className="action day-primary" disabled={!selectedGroup || busy} onClick={() => void applyGroup()}>
                      {mutating ? 'Đang xử lý…' : 'Áp dụng vào ngày này'}
                    </button>
                    {selectedGroup && <button className="action quiet" disabled={busy} onClick={() => setGroupEditor({ group: selectedGroup })}>Sửa nhóm</button>}
                  </div>
                </>
              ) : !groupsError && <p className="day-empty-group">{groupsLoading ? 'Đang tải nhóm…' : 'Tạo một nhóm gồm những việc bạn hay làm cùng nhau.'}</p>}
              <button className="action quiet" disabled={groupsLoading || mutating} onClick={() => setGroupEditor({})}>Tạo nhóm</button>
            </div>
            <div className="day-copy">
              <h3>Chuẩn bị cho ngày mai</h3>
              <div className="actions">
                {!planningTomorrow && <button className="action quiet" disabled={mutating} onClick={() => selectDay(tomorrow)}>Mở ngày mai</button>}
                <button className="action" disabled={mutating} onClick={() => setShowHistory(true)}>Sao chép từ ngày trước</button>
              </div>
            </div>
            <div className="actions">
              <Link className="text-link" href="/calendar">Mở lịch tháng</Link>
              <Link className="text-link" href="/dashboard">Xem tổng quan</Link>
            </div>
          </aside>
        </div>
        <DailyNotebook key={user.id} date={activeDate} />
      </main>
      {editor && <AddTaskModal task={editor.task} date={editor.date} groups={groupLabels}
        initialStartTime={editor.task ? undefined : suggestedStart} onSave={saveTask} onClose={() => setEditor(null)} />}
      {detail && <TaskDetailModal task={detail} date={detail.date} onClose={() => setDetail(null)}
        onEdit={() => { setEditor({ date: detail.date, task: detail }); setDetail(null); }}
        onDelete={() => void changeTask('delete')} onToggleComplete={() => void changeTask('toggle')} />}
      {groupEditor && <TaskGroupEditor group={groupEditor.group} onClose={() => setGroupEditor(null)} onSave={group => {
        void loadTemplates();
        setGroupChoice(group._id);
        setGroupEditor(null);
        setNotice('Đã lưu nhóm. Bạn có thể áp dụng vào ngày đang xem.');
        if (activeDate === today && !tasks.length) void loadSchedule();
      }} />}
      {showHistory && <CopyPreviousTasksModal today={today} tomorrow={tomorrow} onClose={() => setShowHistory(false)} onCopy={outcome => {
        setShowHistory(false);
        void refreshAfterScheduling(outcome);
      }} />}
    </AppFrame>
  );
}
