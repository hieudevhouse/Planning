import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, mongo } from 'mongoose';
import { addDays, planningDay, startOfDay, weekStart } from '../../common/planning-time';
import { Task } from '../tasks/schemas/task.schema';
import { Certificate } from './schemas/certificate.schema';
import { CheckIn } from './schemas/check-in.schema';

@Injectable()
export class CertificatesService {
  constructor(
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(CheckIn.name) private readonly checkIns: Model<CheckIn>,
    @InjectModel(Certificate.name) private readonly certificates: Model<Certificate>,
  ) {}

  async list(userId: string) {
    const owner = new Types.ObjectId(userId);
    const closedBefore = weekStart(planningDay());
    const [stored, attendance] = await Promise.all([
      this.certificates.find({ userId: owner }).lean(),
      this.checkIns.find({ userId: owner, date: { $lt: closedBefore } }).select('date createdAt').lean(),
    ]);
    const awarded: Certificate[] = stored;
    const awardedGold = new Set(awarded.filter(item => item.kind === 'gold').map(item => item.period));
    const attendedWeeks = new Map<string, Set<string>>();
    for (const checkIn of attendance) {
      const day = checkIn.createdAt ? planningDay(checkIn.createdAt) : checkIn.date;
      const monday = weekStart(day);
      if (monday >= closedBefore || awardedGold.has(monday)) continue;
      const days = attendedWeeks.get(monday) ?? new Set<string>();
      days.add(day);
      attendedWeeks.set(monday, days);
    }
    const eligibleWeeks = [...attendedWeeks].filter(([, days]) => days.size === 7).map(([week]) => week).sort();
    if (eligibleWeeks.length) {
      const weeklyTotals = new Map(eligibleWeeks.map(week => [week, { tasks: 0, completed: 0 }]));
      const tasks = await this.tasks.find({
        userId: owner,
        date: { $gte: eligibleWeeks[0], $lte: addDays(eligibleWeeks[eligibleWeeks.length - 1], 6) },
      }).select('date completed completedAt createdAt updatedAt').lean();
      for (const task of tasks) {
        const week = weekStart(task.date);
        const totals = weeklyTotals.get(week);
        if (!totals) continue;
        const cutoff = startOfDay(addDays(week, 7));
        if (task.createdAt && task.createdAt.getTime() >= cutoff) continue;
        totals.tasks++;
        const completedAt = task.completedAt ?? task.updatedAt;
        if (task.completed && completedAt && completedAt.getTime() < cutoff) totals.completed++;
      }
      for (const [week, totals] of weeklyTotals) {
        if (!totals.tasks || totals.completed !== totals.tasks) continue;
        const sunday = addDays(week, 6);
        const gold: Certificate = {
          userId: owner, kind: 'gold', period: week, startDate: week, endDate: sunday, earnedOn: addDays(sunday, 1),
          tasks: totals.tasks, checkIns: 7, goldWeeks: 1,
        };
        await this.save(gold);
        awarded.push(gold);
      }
    }

    const awardedDiamond = new Set(awarded.filter(item => item.kind === 'diamond').map(item => item.period));
    const months = new Map<string, Certificate[]>();
    const goldWeeks = awarded.filter(item => item.kind === 'gold').sort((a, b) => a.period.localeCompare(b.period));
    for (const gold of goldWeeks) {
      const month = gold.endDate.slice(0, 7);
      if (awardedDiamond.has(month)) continue;
      const weeks = months.get(month) ?? [];
      weeks.push(gold);
      months.set(month, weeks);
      if (weeks.length !== 3) continue;
      const nextMonth = new Date(month + '-01T00:00:00Z');
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
      await this.save({
        userId: owner, kind: 'diamond', period: month, startDate: month + '-01',
        endDate: addDays(nextMonth.toISOString().slice(0, 10), -1), earnedOn: gold.earnedOn,
        tasks: weeks.reduce((total, week) => total + week.tasks, 0),
        checkIns: weeks.reduce((total, week) => total + week.checkIns, 0),
        goldWeeks: 3,
      });
    }

    return this.certificates.find({ userId: owner }, { _id: 0, userId: 0, __v: 0 }).sort({ earnedOn: -1, kind: 1 }).lean();
  }

  private async save(certificate: Certificate) {
    const { userId, kind, period } = certificate;
    try {
      await this.certificates.updateOne({ userId, kind, period }, { $setOnInsert: certificate }, { upsert: true });
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) throw error;
    }
  }
}
