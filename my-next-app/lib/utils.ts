import type { Task } from './types';

export function formatTaskTime(hours: number) {
  const minutes = Math.round(hours * 60);
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

export function getOpenTaskSlots(tasks: Task[]) {
  return Array.from({ length: 48 }, (_, index) => index / 2)
    .filter(start => !tasks.some(task => start >= task.start && start < task.start + task.duration));
}
