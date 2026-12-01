export const planningTimeZone = 'Asia/Ho_Chi_Minh';
export type PlanningPeriod = 'day' | 'month' | 'year';

const dateParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: planningTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const dateLabel = new Intl.DateTimeFormat('vi-VN', {
  timeZone: planningTimeZone,
  dateStyle: 'full',
});

export function getPlanningDate(now = new Date()) {
  const parts = dateParts.formatToParts(now);
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-');
}

export function splitPlanningDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return { year, month, day };
}

export function addPlanningDays(date: string, days: number) {
  const next = new Date(date + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function formatPlanningDate(date: string) {
  return dateLabel.format(new Date(date + 'T00:00:00+07:00'));
}

export function planningDateKey(year: number, month: number, day = 1) {
  return [year, month, day].map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0')).join('-');
}

export function formatPlanningPeriod(date: string, period: PlanningPeriod) {
  const { year, month } = splitPlanningDate(date);
  if (period === 'year') return `Năm ${year}`;
  if (period === 'month') return `Tháng ${month}/${year}`;
  return formatPlanningDate(date);
}

export function shiftPlanningPeriod(date: string, period: PlanningPeriod, offset: number) {
  if (period === 'day') return addPlanningDays(date, offset);
  const next = new Date(date + 'T00:00:00Z');
  next.setUTCDate(1);
  if (period === 'month') next.setUTCMonth(next.getUTCMonth() + offset);
  else next.setUTCFullYear(next.getUTCFullYear() + offset);
  return next.toISOString().slice(0, 10);
}
