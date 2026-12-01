'use client';

import Modal from '@/components/ui/Modal';
import type { Task } from '@/lib/types';
import { formatNumber } from '@/lib/numbers';
import { formatTaskTime, getOpenTaskSlots } from '@/lib/utils';

interface DayTimelineModalProps {
  date: { day: number; month: number; year: number };
  tasks: Task[];
  onClose: () => void;
  onAddTask: (startTime: number) => void;
  onTaskClick: (index: number, dateKey: string) => void;
  onGoToToday?: () => void;
}

export default function DayTimelineModal({ date, tasks, onClose, onAddTask, onTaskClick, onGoToToday }: DayTimelineModalProps) {
  const { year, month, day } = date;
  const dateKey = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
  const label = new Date(year, month - 1, day).toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });
  const sortedTasks = tasks.map((task, index) => ({ task, index })).sort((a, b) => a.task.start - b.task.start);
  const openSlots = getOpenTaskSlots(tasks);
  const defaultSlot = openSlots.find(start => start >= 9) ?? openSlots[0];
  const completed = tasks.filter(task => task.completed).length;

  return (
    <Modal title={label} onClose={onClose} wide>
      <div className="timeline-header">
        <p className="muted" style={{ alignSelf: 'center' }}>{formatNumber(completed)}/{formatNumber(tasks.length)} công việc hoàn thành</p>
        <div className="actions">
          {onGoToToday && <button className="action quiet" onClick={onGoToToday}>Hôm nay</button>}
          {defaultSlot !== undefined && <button className="action primary" onClick={() => onAddTask(defaultSlot)}>Thêm công việc</button>}
        </div>
      </div>
      <div>
        {!sortedTasks.length && <p className="empty">Chưa có công việc trong ngày.</p>}
        {sortedTasks.map(({ task, index }) => (
          <div className="timeline-row" key={task._id ?? index}>
            <time>{formatTaskTime(task.start)}</time>
            <button
              className={'timeline-item booked' + (task.completed ? ' done' : '')}
              type="button"
              onClick={() => onTaskClick(index, dateKey)}
            >
              <strong>{task.name}</strong>
              <span>{task.completed ? 'Đã xong' : formatTaskTime(task.start + task.duration)}</span>
            </button>
          </div>
        ))}
      </div>
      {openSlots.length > 0 && (
        <details className="time-slots">
          <summary>Chọn khung giờ trống</summary>
          <div className="actions">
            {openSlots.map(start => <button key={start} className="action quiet" onClick={() => onAddTask(start)}>{formatTaskTime(start)}</button>)}
          </div>
        </details>
      )}
    </Modal>
  );
}
