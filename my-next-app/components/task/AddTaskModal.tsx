'use client';

import { useId, useState, type FormEvent } from 'react';
import Modal from '@/components/ui/Modal';
import NumberInput from '@/components/ui/NumberInput';
import { getApiErrorMessage } from '@/lib/api';
import { numberInputValue } from '@/lib/numbers';
import type { Task } from '@/lib/types';
import { formatTaskTime } from '@/lib/utils';

interface AddTaskModalProps {
  onClose: () => void;
  onSave: (task: Task, date?: string) => void | Promise<void>;
  initialStartTime?: number;
  task?: Task;
  date?: string;
  groups?: string[];
  withGroup?: boolean;
}

export default function AddTaskModal({ onClose, onSave, initialStartTime, task, date, groups = [], withGroup = true }: AddTaskModalProps) {
  const [time, setTime] = useState(formatTaskTime(initialStartTime ?? task?.start ?? 9));
  const [durationMinutes, setDurationMinutes] = useState(String(Math.round((task?.duration ?? 1) * 60)));
  const [name, setName] = useState(task?.name ?? '');
  const [note, setNote] = useState(task?.note ?? '');
  const [group, setGroup] = useState(task?.group ?? '');
  const [scheduledDate, setScheduledDate] = useState(date ?? '');
  const groupListId = useId();
  const [priority, setPriority] = useState<Task['priority']>(task?.priority ?? 'medium');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [hours, minutes] = time.split(':').map(Number);
  const startMinute = hours * 60 + minutes;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return setError('Nhập tên công việc.');
    const duration = numberInputValue(durationMinutes);
    if (!Number.isInteger(duration) || duration < 1) return setError('Nhập thời lượng ít nhất 1 phút.');
    if (startMinute + duration > 1440) return setError('Công việc cần kết thúc trước hoặc đúng 24:00.');
    setError('');
    setSaving(true);
    try {
      await onSave({
        name: name.trim(), start: startMinute / 60, duration: duration / 60, note: note.trim(), group: group.trim(),
        priority, completed: task?.completed ?? false,
      }, date ? scheduledDate : undefined);
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể lưu công việc.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={task ? 'Sửa công việc' : 'Thêm công việc'} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        {error && <p className="status" role="alert">{error}</p>}
        <label className="field">Tên công việc
          <input className="control" value={name} maxLength={200} onChange={event => setName(event.target.value)} required />
        </label>
        {(date || withGroup) && <div className="field-pair">
          {date && <label className="field">Ngày thực hiện
            <input className="control" type="date" value={scheduledDate} onChange={event => setScheduledDate(event.target.value)} required />
          </label>}
          {withGroup && <label className="field">Nhãn nhóm
            <input className="control" list={groupListId} value={group} maxLength={60} placeholder="Tùy chọn" onChange={event => setGroup(event.target.value)} />
          </label>}
          {withGroup && <datalist id={groupListId}>{groups.map(name => <option key={name} value={name} />)}</datalist>}
        </div>}
        <div className="field-pair">
          <label className="field">Giờ bắt đầu
            <input className="control" type="time" required value={time} onChange={event => setTime(event.target.value)} />
          </label>
          <label className="field">Thời lượng (phút)
            <NumberInput className="control" min={1} max={1440} required value={durationMinutes} onValueChange={setDurationMinutes} />
          </label>
        </div>
        <label className="field">Ưu tiên
          <select className="control" value={priority} onChange={event => setPriority(event.target.value as Task['priority'])}>
            <option value="low">Thấp</option><option value="medium">Trung bình</option><option value="high">Cao</option>
          </select>
        </label>
        <label className="field">Ghi chú
          <textarea className="control" value={note} rows={3} maxLength={1000} onChange={event => setNote(event.target.value)} />
        </label>
        <button className="action primary" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu công việc'}</button>
      </form>
    </Modal>
  );
}
