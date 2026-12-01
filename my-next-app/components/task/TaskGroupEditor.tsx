'use client';

import { useState, type FormEvent } from 'react';
import Modal from '@/components/ui/Modal';
import { getApiErrorMessage, taskApi } from '@/lib/api';
import type { Task, TaskGroup, TaskGroupDraftItem } from '@/lib/types';
import { formatTaskTime, getOpenTaskSlots } from '@/lib/utils';
import AddTaskModal from './AddTaskModal';

export default function TaskGroupEditor({ group, onClose, onSave }: {
  group?: TaskGroup;
  onClose: () => void;
  onSave: (group: TaskGroup) => void;
}) {
  const [name, setName] = useState(group?.name ?? '');
  const [items, setItems] = useState<{ key: string; task: TaskGroupDraftItem }[]>(() =>
    (group?.tasks ?? []).map(task => ({ key: task._id, task })),
  );
  const [active, setActive] = useState<{ key?: string; task?: TaskGroupDraftItem } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const slots = getOpenTaskSlots(items.map(({ task }) => ({ ...task, completed: false })));
  const nextStart = slots.find(start => start >= 9) ?? slots[0];

  function saveItem({ name, start, duration, priority, note }: Task) {
    const task = { _id: active?.task?._id, name, start, duration, priority, note };
    const key = active?.key;
    setItems(current => key
      ? current.map(item => item.key === key ? { key, task } : item)
      : [...current, { key: crypto.randomUUID(), task }]);
    setActive(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || active) return;
    if (!name.trim() || !items.length) {
      setError('Nhập tên nhóm và thêm ít nhất một công việc.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      onSave(await taskApi.saveGroup({ name: name.trim(), tasks: items.map(item => item.task) }, group?._id));
    } catch (error) {
      setError(getApiErrorMessage(error, 'Không thể lưu nhóm công việc.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Modal title={group ? 'Sửa nhóm công việc' : 'Tạo nhóm công việc'} wide onClose={() => { if (!saving) onClose(); }}>
        <form className="form-grid" onSubmit={save}>
          {error && <p className="status" role="alert">{error}</p>}
          <label className="field">Tên nhóm<input className="control" value={name} onChange={event => setName(event.target.value)} maxLength={60} required /></label>
          {items.length > 0 ? (
            <ul className="record-list">
              {items.map(({ key, task }) => (
                <li className="record group-editor-row" key={key}>
                  <div className="record-body"><strong>{task.name}</strong><small>{formatTaskTime(task.start)} – {formatTaskTime(task.start + task.duration)}</small></div>
                  <div className="actions">
                    <button className="action quiet icon" type="button" aria-label={'Sửa ' + task.name} onClick={() => setActive({ key, task })} disabled={saving}><i className="fa-solid fa-pen" aria-hidden="true" /></button>
                    <button className="action quiet icon danger" type="button" aria-label={'Bỏ ' + task.name + ' khỏi nhóm'} onClick={() => setItems(items => items.filter(item => item.key !== key))} disabled={saving}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="muted">Thêm những việc bạn muốn dùng lại vào nhiều ngày.</p>}
          <div className="actions">
            <button className="action" type="button" disabled={saving || items.length >= 100} onClick={() => setActive({})}>Thêm việc vào nhóm</button>
            <button className="action primary" type="submit" disabled={saving || !items.length}>{saving ? 'Đang lưu…' : 'Lưu nhóm'}</button>
          </div>
        </form>
      </Modal>
      {active && <AddTaskModal withGroup={false}
        task={active.task ? { ...active.task, completed: false } : undefined}
        initialStartTime={active.task ? undefined : nextStart}
        onClose={() => setActive(null)} onSave={saveItem} />}
    </>
  );
}
