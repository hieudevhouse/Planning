import { shiftPlanningPeriod, type PlanningPeriod } from '@/lib/planning-date';

const modes = [
  ['day', 'Ngày'],
  ['month', 'Tháng'],
  ['year', 'Năm'],
] as const;
const years = Array.from({ length: 201 }, (_, index) => 2100 - index);

export default function PeriodPicker({ date, period, onDateChange, onPeriodChange }: {
  date: string;
  period: PlanningPeriod;
  onDateChange: (date: string) => void;
  onPeriodChange: (period: PlanningPeriod) => void;
}) {
  const label = modes.find(([mode]) => mode === period)?.[1] ?? 'Kỳ';
  const previous = shiftPlanningPeriod(date, period, -1);
  const next = shiftPlanningPeriod(date, period, 1);

  return (
    <div className="panel period-picker">
      <div className="segmented" aria-label="Kiểu xem">
        {modes.map(([value, text]) => (
          <button key={value} type="button" aria-pressed={value === period} onClick={() => onPeriodChange(value)}>{text}</button>
        ))}
      </div>
      <div className="period-stepper">
        <button type="button" className="action icon quiet" aria-label={label + ' trước'}
          disabled={previous < '1900-01-01'} onClick={() => onDateChange(previous)}>‹</button>
        {period === 'year' ? (
          <select className="control" aria-label="Chọn năm" value={date.slice(0, 4)} onChange={event => onDateChange(event.target.value + '-01-01')}>
            {years.map(year => <option value={year} key={year}>{year}</option>)}
          </select>
        ) : period === 'month' ? (
          <input className="control" type="month" aria-label="Chọn tháng" min="1900-01" max="2100-12" value={date.slice(0, 7)} onChange={event => {
            if (/^\d{4}-(0[1-9]|1[0-2])$/.test(event.target.value) && event.target.validity.valid) onDateChange(event.target.value + '-01');
          }} />
        ) : (
          <input className="control" type="date" aria-label="Chọn ngày" min="1900-01-01" max="2100-12-31" value={date} onChange={event => {
            if (event.target.value && event.target.validity.valid) onDateChange(event.target.value);
          }} />
        )}
        <button type="button" className="action icon quiet" aria-label={label + ' sau'}
          disabled={next > '2100-12-31'} onClick={() => onDateChange(next)}>›</button>
      </div>
    </div>
  );
}
