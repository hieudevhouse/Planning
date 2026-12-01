import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, mongo } from 'mongoose';
import { addDays, planningDay, startOfDay } from '../../common/planning-time';
import { Task } from '../tasks/schemas/task.schema';
import { CheckIn } from './schemas/check-in.schema';

function dateStreak(days: string[], today: string) {
  const dates = [...new Set(days)].filter(day => day <= today).sort().reverse();
  const lastDate = dates[0] ?? null;
  let active = lastDate === today || lastDate === addDays(today, -1);
  let run = 0;
  let current = 0;
  let longest = 0;
  let previous: string | undefined;
  for (const day of dates) {
    if (previous && day !== addDays(previous, -1)) {
      run = 0;
      active = false;
    }
    run++;
    if (active) current = run;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { current, longest, lastDate };
}

@Injectable()
export class StatisticsService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(CheckIn.name) private readonly checkIns: Model<CheckIn>,
  ) {}

  async getReminders(userId: string) {
    const now = new Date();
    const today = planningDay(now);
    const tomorrow = addDays(today, 1);
    const localMinutes = (now.getTime() - startOfDay(today)) / 60_000;
    const evening = localMinutes >= 21 * 60;
    const [tasks, checkIns] = await Promise.all([
      this.tasks.find({ userId: new Types.ObjectId(userId), date: evening ? { $in: [today, tomorrow] } : today })
        .select('date name start duration completed').sort({ start: 1 }).lean(),
      this.getCheckInHistory(userId, today, today),
    ]);
    const todaysTasks = tasks.filter(task => task.date === today);
    return {
      today,
      unfinished: todaysTasks.filter(task => !task.completed).map(task => ({
        name: task.name,
        overdue: localMinutes >= Math.round((task.start + task.duration) * 60),
      })),
      checkedIn: checkIns.length > 0,
      plannedToday: todaysTasks.length > 0,
      needsTomorrowPlan: evening && !tasks.some(task => task.date === tomorrow),
    };
  }

  async getUserStats(userId: string) {
    const today = planningDay();
    const [taskDays, checkInStreak] = await Promise.all([this.taskDays(userId), this.checkInStreak(userId, today)]);
    const completeDays = taskDays.filter(day => day.total === day.completed).map(day => day._id);
    return {
      completedTasks: taskDays.reduce((total, day) => total + day.completed, 0),
      taskStreak: dateStreak(completeDays, today),
      checkInStreak,
      totalFocusHours: Math.round(taskDays.reduce((total, day) => total + day.hours, 0) * 10) / 10,
      goalsAchieved: completeDays.length,
    };
  }

  async getStreaks(userId: string) {
    const today = planningDay();
    const [taskDays, checkInStreak] = await Promise.all([this.taskDays(userId), this.checkInStreak(userId, today)]);
    return {
      taskStreak: dateStreak(taskDays.filter(day => day.total === day.completed).map(day => day._id), today),
      checkInStreak,
    };
  }

  private taskDays(userId: string) {
    return this.tasks.aggregate<{ _id: string; total: number; completed: number; hours: number }>([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: {
        _id: '$date',
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$completed', true] }, 1, 0] } },
        hours: { $sum: { $cond: [{ $eq: ['$completed', true] }, '$duration', 0] } },
      } },
    ]);
  }

  private async checkInStreak(userId: string, today: string) {
    const history = await this.getCheckInHistory(userId, undefined, today);
    return dateStreak(history.map(entry => entry.date), today);
  }

  async checkIn(userId: string) {
    const owner = new Types.ObjectId(userId);
    const now = new Date();
    const today = planningDay(now);
    if ((await this.getCheckInHistory(userId, today, today)).length) {
      throw new BadRequestException('Bạn đã điểm danh hôm nay rồi');
    }
    try {
      await this.checkIns.create({ userId: owner, date: today, createdAt: now });
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) throw error;
      throw new BadRequestException('Bạn đã điểm danh hôm nay rồi');
    }
    const streak = await this.checkInStreak(userId, today);
    return { message: 'Điểm danh thành công!', date: today, streak: streak.current };
  }

  async getCheckInHistory(userId: string, startDate?: string, endDate?: string) {
    for (const date of [startDate, endDate]) {
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(startOfDay(date)) || addDays(date, 0) !== date)) {
        throw new BadRequestException('Ngày điểm danh không hợp lệ.');
      }
    }
    const filter: { userId: Types.ObjectId; date?: { $gte?: string; $lte?: string } } = { userId: new Types.ObjectId(userId) };
    if (startDate || endDate) filter.date = {
      ...(startDate && { $gte: addDays(startDate, -1) }),
      ...(endDate && { $lte: endDate }),
    };
    const checkIns = await this.checkIns.find(filter).select('date createdAt').sort({ createdAt: -1 }).lean();
    const days = new Map<string, { date: string; createdAt: Date }>();
    for (const entry of checkIns) {
      const day = entry.createdAt ? planningDay(entry.createdAt) : entry.date;
      if ((!startDate || day >= startDate) && (!endDate || day <= endDate) && !days.has(day)) {
        days.set(day, { date: day, createdAt: entry.createdAt });
      }
    }
    return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
  }
}
