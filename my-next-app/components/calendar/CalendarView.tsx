import type { Tasks } from '@/lib/types';
import { formatNumber } from '@/lib/numbers';

interface CalendarViewProps {
  tasks: Tasks;
  onDayClick: (day: number, month: number, year: number) => void;
  currentMonth: { year: number; month: number };
  today: { year: number; month: number; day: number };
}

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export default function CalendarView({ tasks, onDayClick, currentMonth, today }: CalendarViewProps) {
  const { year, month } = currentMonth;
  const firstOffset = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month, 0).getDate();
  const cellCount = Math.ceil((firstOffset + daysInMonth) / 7) * 7;

  return (
    <section className="panel calendar-panel" aria-label="Lịch theo tháng">
      <div className="calendar-toolbar">
        <h2>Tháng {month}, {year}</h2>
      </div>
      <div className="calendar-grid">
        {weekdays.map(day => <div key={day} className="calendar-label">{day}</div>)}
        {Array.from({ length: cellCount }, (_, index) => {
          const date = new Date(year, month - 1, index - firstOffset + 1);
          const day = date.getDate();
          if (date.getMonth() !== month - 1) {
            return <div key={index} className="calendar-cell outside" aria-hidden="true"><span className="date-number">{day}</span></div>;
          }

          const key = [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');
          const dayTasks = tasks[key] ?? [];
          const isToday = year === today.year && month === today.month && day === today.day;

          return (
            <button
              key={index}
              type="button"
              className={'calendar-cell' + (isToday ? ' today' : '')}
              onClick={() => onDayClick(day, month, year)}
              aria-current={isToday ? 'date' : undefined}
              aria-label={day + '/' + month + '/' + year + ', ' + formatNumber(dayTasks.length) + ' công việc'}
            >
              <span className="date-number">{day}</span>
              {dayTasks.slice(0, 2).map((task, taskIndex) => (
                <span key={task._id ?? taskIndex} className={'calendar-task' + (task.completed ? ' done' : '')}>{task.name}</span>
              ))}
              {dayTasks.length > 2 && <span className="calendar-count">+{formatNumber(dayTasks.length - 2)}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
