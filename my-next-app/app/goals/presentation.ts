import { goalProgress, isVnd } from 'my-nest-project/goal-math';
import { formatNumber } from '@/lib/numbers';
import type { Goal } from '@/lib/types';

export const categories: Record<string, string> = {
  finance: 'Tài chính', career: 'Sự nghiệp', learning: 'Học tập', health: 'Sức khỏe',
  personal: 'Phát triển bản thân', business: 'Kinh doanh', other: 'Khác',
};
export const plans = { initial: 'Kế hoạch đầu năm', added: 'Bổ sung trong năm' };
export type Plan = keyof typeof plans;
export const operations = {
  add: ['+', 'Cộng'], subtract: ['−', 'Trừ'], multiply: ['×', 'Nhân'], divide: ['÷', 'Chia'],
};

export function planOf(goal: Goal): Plan {
  // Older goals have no explicit plan. January in Vietnam is the initial planning period.
  if (goal.plan) return goal.plan;
  const created = goal.createdAt ? new Date(Date.parse(goal.createdAt) + 7 * 3600000).toISOString() : goal.startDate;
  return created.slice(0, 7) <= goal.startDate.slice(0, 4) + '-01' ? 'initial' : 'added';
}

export function quantity(value: number, unit: string) {
  return formatNumber(value) + ' ' + (isVnd(unit) ? '₫' : unit);
}
export function localDate(date: string) {
  return date.split('-').reverse().join('/');
}

export function summarize(goals: Goal[]) {
  const count = goals.length;
  const done = goals.filter(goal => goal.status === 'completed').length;
  const percent = count ? goals.reduce((sum, goal) => sum + goalProgress(goal).bar, 0) / count : 0;
  return { count, done, percent: Math.floor(percent * 10) / 10 };
}
