import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Goal } from './goal.schema';
import { CreateGoalDto, GoalEntryDto, UpdateGoalDto } from './goal.dto';

function validDate(date: string) {
  const parsed = new Date(date + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

const goalIsComplete = {
  $or: [
    { $eq: ['$status', 'completed'] },
    { $gte: [
      { $sum: { $map: { input: { $ifNull: ['$entries', []] }, as: 'entry', in: { $toDecimal: '$$entry.amount' } } } },
      { $toDecimal: '$target' },
    ] },
  ],
};
const editable = { $expr: { $not: [goalIsComplete] } };
const completedStatus = { $set: { status: { $cond: [goalIsComplete, 'completed', '$status'] } } };

@Injectable()
export class GoalsService {
  constructor(@InjectModel(Goal.name) private readonly goals: Model<Goal>) {}

  private dates(start: string, end: string) {
    if (!validDate(start) || !validDate(end) || end < start) throw new BadRequestException('Khoảng ngày không hợp lệ');
  }
  private id(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Mã mục tiêu không hợp lệ');
    return new Types.ObjectId(id);
  }
  async list(userId: string) {
    return this.goals.aggregate<Goal>([
      { $match: { userId: this.id(userId) } },
      { $sort: { deadline: 1, createdAt: -1 } },
      completedStatus,
    ]);
  }
  async create(userId: string, dto: CreateGoalDto) {
    this.dates(dto.startDate, dto.deadline);
    return this.goals.create({ ...dto, userId: this.id(userId) });
  }
  async update(userId: string, id: string, dto: UpdateGoalDto) {
    const identity = this.identity(userId, id);
    const goal = await this.readGoal(identity);
    if (goal.status === 'completed') this.locked();
    this.dates(dto.startDate ?? goal.startDate, dto.deadline ?? goal.deadline);
    const dateSnapshot = dto.startDate || dto.deadline ? { startDate: goal.startDate, deadline: goal.deadline } : {};
    const result = await this.goals.findOneAndUpdate({ ...identity, ...editable, ...dateSnapshot }, dto, { returnDocument: 'after', runValidators: true });
    const current = await this.readGoal(identity);
    if (!result) {
      if (current.status === 'completed') this.locked();
      throw new ConflictException('Mục tiêu vừa được cập nhật. Hãy tải lại và thử lại.');
    }
    return current;
  }
  async remove(userId: string, id: string) {
    const identity = this.identity(userId, id);
    const result = await this.goals.deleteOne({ ...identity, ...editable });
    if (!result.deletedCount) {
      await this.readGoal(identity);
      this.locked();
    }
    return { deleted: true };
  }
  async addEntry(userId: string, id: string, dto: GoalEntryDto) {
    if (!validDate(dto.date)) throw new BadRequestException('Ngày không hợp lệ');
    const identity = this.identity(userId, id);
    const result = await this.goals.findOneAndUpdate({ ...identity, ...editable }, { $push: { entries: dto } }, { returnDocument: 'after', runValidators: true });
    const current = await this.readGoal(identity);
    if (!result) this.locked();
    return current;
  }
  async removeEntry(userId: string, id: string, entryId: string) {
    const identity = this.identity(userId, id);
    const entry = this.id(entryId);
    const result = await this.goals.findOneAndUpdate({ ...identity, ...editable, 'entries._id': entry }, { $pull: { entries: { _id: entry } } }, { returnDocument: 'after' });
    const current = await this.readGoal(identity);
    if (!result) {
      if (current.status === 'completed') this.locked();
      throw new NotFoundException('Không tìm thấy lần ghi nhận');
    }
    return current;
  }

  private identity(userId: string, id: string) {
    return { _id: this.id(id), userId: this.id(userId) };
  }

  private async readGoal(identity: { _id: Types.ObjectId; userId: Types.ObjectId }) {
    const [goal] = await this.goals.aggregate<Goal>([{ $match: identity }, completedStatus]);
    if (!goal) throw new NotFoundException('Không tìm thấy mục tiêu');
    return goal;
  }

  private locked(): never {
    throw new ConflictException('Mục tiêu đã hoàn thành và đã được khóa.');
  }
}
