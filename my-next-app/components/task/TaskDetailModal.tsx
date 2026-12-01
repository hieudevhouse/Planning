import Modal from '@/components/ui/Modal';
import type { Task } from '@/lib/types';
import { formatTaskTime } from '@/lib/utils';
import { formatPlanningDate } from '@/lib/planning-date';

interface TaskDetailModalProps {
  task: Task;
  date?: string;
  onClose: () => void;
  onToggleComplete: () => void;
  onDelete: () => void;
  onEdit?: () => void;
}

const priorityLabels = { high: 'Cao', medium: 'Trung bình', low: 'Thấp' };

export default function TaskDetailModal({ task, date, onClose, onToggleComplete, onDelete, onEdit }: TaskDetailModalProps) {
  return (
    <Modal title={task.name} onClose={onClose}>
      <div className="stack">
        <dl className="detail-list">
          {date && <div><dt>Ngày thực hiện</dt><dd>{formatPlanningDate(date)}</dd></div>}
          <div><dt>Thời gian</dt><dd>{formatTaskTime(task.start)} – {formatTaskTime(task.start + task.duration)}</dd></div>
          {task.group && <div><dt>Nhóm việc</dt><dd>{task.group}</dd></div>}
          <div><dt>Ưu tiên</dt><dd>{priorityLabels[task.priority]}</dd></div>
          <div><dt>Trạng thái</dt><dd className={task.completed ? 'success' : 'accent'}>{task.completed ? 'Đã hoàn thành' : 'Chưa hoàn thành'}</dd></div>
        </dl>
        {task.note && <p className="muted break-words whitespace-pre-wrap">{task.note}</p>}
        <div className="actions">
          <button className="action primary" onClick={onToggleComplete}>{task.completed ? 'Bỏ hoàn thành' : 'Đánh dấu hoàn thành'}</button>
          {onEdit && <button className="action quiet" onClick={onEdit}>Sửa</button>}
          <button className="action quiet danger" onClick={() => { if (confirm('Xóa công việc này?')) onDelete(); }}>Xóa</button>
        </div>
      </div>
    </Modal>
  );
}
