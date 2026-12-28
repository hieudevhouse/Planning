// lib/types.ts

export interface Task {
  _id?: string; // MongoDB ID
  name: string;
  start: number; // Giờ bắt đầu, độ chính xác một phút.
  duration: number; // Thời lượng tính theo giờ.
  priority: 'low' | 'medium' | 'high';
  note?: string;
  group?: string;
  completed: boolean;
}

export interface Tasks {
  [dateKey: string]: Task[]; // dateKey format: "YYYY-MM-DD"
}

export type TaskGroupDraftItem = Omit<Task, 'completed' | 'group'>;

export interface TaskGroup {
  isDefault?: boolean;
  _id: string;
  name: string;
  tasks: (TaskGroupDraftItem & { _id: string })[];
}

export interface ScheduleResult {
  date: string;
  copied: string[];
  existing: string[];
  conflicts: string[];
}

export interface User {
  _id: string;
  email: string;
  name: string;
}

export interface GoalEntry {
  operation?: 'add' | 'subtract' | 'multiply' | 'divide';
  _id: string;
  amount: number;
  date: string;
  note: string;
}

export interface Goal {
  plan?: 'initial' | 'added';
  createdAt?: string;
  milestones?: { name: string; target: number }[];
  _id: string;
  name: string;
  description: string;
  category: string;
  period: string;
  startDate: string;
  deadline: string;
  target: number;
  unit: string;
  priority: string;
  status: string;
  entries: GoalEntry[];
}

export interface Certificate {
  kind: 'gold' | 'diamond';
  period: string;
  startDate: string;
  endDate: string;
  earnedOn: string;
  tasks: number;
  checkIns: number;
  goldWeeks: number;
}

export interface DailyReminders {
  today: string;
  unfinished: { name: string; overdue: boolean }[];
  checkedIn: boolean;
  plannedToday: boolean;
  needsTomorrowPlan: boolean;
}

export interface QuickLink {
  _id?: string;
  id?: string;
  name: string;
  url: string;
}

export interface AppGroup {
  _id: string;
  categoryName: string;
  apps: QuickLink[];
}

export interface DayNote {
  date: string;
  title: string;
  body: string;
  version: number;
  updatedAt: string | null;
}
