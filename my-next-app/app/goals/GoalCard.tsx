import { goalProgress, isVnd } from 'my-nest-project/goal-math';
import type { Goal } from '@/lib/types';
import { formatNumber as num } from '@/lib/numbers';
import { categories, localDate, operations, quantity } from './presentation';

type Props = {
  goal: Goal; today: string; busy: boolean;
  edit: () => void; record: () => void; remove: (entryId?: string) => void;
};

export default function GoalCard({ goal, today, busy, edit, record, remove }: Props) {
  const { total, percent, difference, bar, balances } = goalProgress(goal);
  const { unit, target, milestones = [] } = goal;
  const done = goal.status === 'completed';
  const days = Math.max(0, (Date.parse(goal.deadline) - Date.parse(goal.startDate > today ? goal.startDate : today)) / 86400000 + 1);
  const status = done ? 'Đã hoàn thành' : goal.status === 'paused' ? 'Tạm dừng' : !days ? 'Quá hạn' : goal.startDate > today ? 'Sắp bắt đầu' : 'Đang thực hiện';
  const reached = milestones.filter(m => m.target <= total).length;
  const daily = isVnd(unit) ? Math.ceil(difference / days) : Math.ceil(difference / days * 100) / 100;
  return (
    <article className={'target-card' + (done ? ' achieved' : '')}>
      <div className="goal-line">
        <span className="target-meta">{categories[goal.category]} · {goal.period === 'monthly' ? 'Tháng' : 'Năm'}</span>
        <span className={'target-state' + (done ? ' finished' : !days ? ' late' : '')}>{done && '✓ '}{status}</span>
      </div>
      <div>
        <h3>{goal.name}</h3>
        {goal.description && <p className="goal-description muted">{goal.description}</p>}
      </div>
      <div className="target-values">
        <div><small>Thực hiện</small><strong>{quantity(total, unit)}</strong></div>
        <div><small>Chỉ tiêu</small><strong>{quantity(target, unit)}</strong></div>
      </div>
      <div className="target-progress">
        <div className="goal-line">
          <span>{!difference ? 'Đạt chỉ tiêu' : (total > target ? 'Vượt ' : 'Còn thiếu ') + quantity(difference, unit)}</span>
          <strong>{num(percent)}%</strong>
        </div>
        <progress className="goal-track" aria-label={'Tiến độ ' + goal.name} value={bar} max={100} />
      </div>
      <div className="target-timing">
        <span>Hạn {localDate(goal.deadline)}</span>
        {!done && days > 0 && <span>Cần {quantity(daily, unit)}/ngày</span>}
      </div>
      {milestones.length > 0 && <details className="target-detail" open={milestones.length <= 4}>
        <summary>Các mốc nhỏ · {reached}/{milestones.length}</summary>
        {milestones.map((step, i) => {
          const prev = milestones[i - 1]?.target ?? 0;
          const fraction = Math.max(0, Math.min(1, (total - prev) / (step.target - prev)));
          return (
            <div className={'target-step' + (fraction === 1 ? ' checked' : '')} key={i}>
              <span aria-hidden="true">{fraction === 1 ? '✓' : i + 1}</span>
              <div><div className="goal-line"><b>{step.name}</b><small>{quantity(step.target, unit)} · {num(Math.floor(fraction * 100))}%</small></div>
                <progress className="goal-track" max={1} value={fraction} aria-label={step.name} /></div>
            </div>
          );
        })}
      </details>}
      {goal.entries.length > 0 && <details className="target-detail">
        <summary>Lịch sử ghi nhận · {goal.entries.length}</summary>
        {goal.entries.map((entry, i) => (
          <div className="record" key={entry._id}>
            <div className="record-body">
              <strong>{operations[entry.operation ?? 'add'][0]} {num(entry.amount)} = {quantity(balances[i], unit)}</strong>
              <small>{localDate(entry.date)}{entry.note && ' · ' + entry.note}</small>
            </div>
            {!done && <button className="action quiet danger" disabled={busy} onClick={() => remove(entry._id)}>Xóa</button>}
          </div>
        )).reverse()}
      </details>}
      {!done && <footer className="actions">
        <button className="action primary" onClick={record} disabled={busy}>+ Ghi nhận</button>
        <button className="action quiet" onClick={edit} disabled={busy}>Sửa</button>
        <button className="action quiet danger" onClick={() => remove()} disabled={busy}>Xóa</button>
      </footer>}
    </article>
  );
}
