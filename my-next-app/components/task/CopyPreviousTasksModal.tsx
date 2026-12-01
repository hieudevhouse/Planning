'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Modal from '@/components/ui/Modal';
import { getApiErrorMessage, taskApi, type ApiTask } from '@/lib/api';
import { addPlanningDays, formatPlanningDate } from '@/lib/planning-date';
import type { ScheduleResult } from '@/lib/types';
import { formatTaskTime } from '@/lib/utils';

export default function CopyPreviousTasksModal({ today, tomorrow, onClose, onCopy }: {
  today: string;
  tomorrow: string;
  onClose: () => void;
  onCopy: (result: ScheduleResult) => void;
}) {
  const [sourceDate, setSourceDate] = useState(() => addPlanningDays(today, -1));
  const [tasks, setTasks] = useState<ApiTask[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!sourceDate) return;
    const controller = new AbortController();
    taskApi.getAll({ date: sourceDate }, controller.signal).then(items => {
      if (!controller.signal.aborted) setTasks(items);
    }).catch(error => {
      if (!controller.signal.aborted) setError(getApiErrorMessage(error, 'Không thể tải ngày nguồn.'));
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [sourceDate]);

  async function copy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading || !sourceDate || !selected.length) return;
    setSaving(true);
    setError('');
    try {
      onCopy(await taskApi.copyTasks(sourceDate, tomorrow, selected));
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể sao chép công việc.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Sao chép từ ngày trước" wide onClose={() => { if (!saving) onClose(); }}>
      <form className="form-grid" onSubmit={copy}>
        <p className="muted">Ngày đích là {formatPlanningDate(tomorrow)}.</p>
        {error && <p className="status" role="alert">{error}</p>}
        <label className="field">Ngày nguồn
          <input className="control" type="date" max={today} required value={sourceDate} disabled={saving} onChange={event => {
            setSourceDate(event.target.value);
            setTasks([]);
            setSelected([]);
            setError('');
            setLoading(Boolean(event.target.value));
          }} />
        </label>
        {loading ? <p className="muted" role="status">Đang tải công việc…</p> : tasks.length ? (
          <fieldset className="form-grid">
            <legend className="field">Công việc cần sao chép</legend>
            <button className="text-link" type="button" disabled={saving} onClick={() => setSelected(selected.length === tasks.length ? [] : tasks.map(task => task._id))}>
              {selected.length === tasks.length ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
            </button>
            <ul className="record-list">
              {tasks.map(task => (
                <li className="record" key={task._id}>
                  <label className="task-copy-choice">
                    <input type="checkbox" checked={selected.includes(task._id)} disabled={saving} onChange={event => {
                      const checked = event.target.checked;
                      setSelected(ids => checked ? [...ids, task._id] : ids.filter(id => id !== task._id));
                    }} />
                    <span className="record-body"><strong>{task.name}</strong><small>{formatTaskTime(task.start)} – {formatTaskTime(task.start + task.duration)}</small></span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        ) : sourceDate && !error ? <p className="muted">Ngày này chưa có công việc.</p> : null}
        <button className="action primary" type="submit" disabled={saving || loading || !selected.length}>
          {saving ? 'Đang sao chép…' : 'Sao chép sang ngày mai'}
        </button>
      </form>
    </Modal>
  );
}
