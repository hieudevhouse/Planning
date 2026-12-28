import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Error as MongooseError, HydratedDocument, Model, Types } from 'mongoose';
import { Goal } from './goal.schema';
import { CreateGoalDto, GoalEntryDto, UpdateGoalDto } from './goal.dto';
import { goalProgress, maxGoalAmount } from './goal-math';

function validDate(date: string) {
  const parsed = new Date(date + 'T00:00:00.000Z');
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}

function withStatus<T extends Goal>(goal: T) {
  return goalProgress(goal).reached ? { ...goal, status: 'completed' } : goal;
}

@Injectable()
export class GoalsService {
  constructor(@InjectModel(Goal.name) private readonly goals: Model<Goal>) {}

  private validate(goal: CreateGoalDto) {
    if (!validDate(goal.startDate) || !validDate(goal.deadline) || goal.deadline < goal.startDate) {
      throw new BadRequestException('Khoảng ngày không hợp lệ.');
    }
    if (!goal.name?.trim() || !goal.unit?.trim() || !(goal.target > 0)) {
      throw new BadRequestException('Cần nhập tên, đơn vị và chỉ tiêu lớn hơn 0.');
    }
    let previous = 0;
    for (const step of goal.milestones ?? []) {
      if (!step?.name?.trim() || !(step.target > previous && step.target <= goal.target)) {
        throw new BadRequestException('Mỗi mốc cần có tên và chỉ tiêu tăng dần, không vượt mục tiêu.');
      }
      previous = step.target;
    }
  }

  private id(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Mã mục tiêu không hợp lệ.');
    return new Types.ObjectId(id);
  }

  async list(userId: string) {
    const goals = await this.goals.find({ userId: this.id(userId) }).sort({ deadline: 1, createdAt: -1 }).lean();
    return goals.map(withStatus);
  }

  async create(userId: string, dto: CreateGoalDto) {
    this.validate(dto);
    return this.goals.create({ ...dto, userId: this.id(userId) });
  }

  private async editable(userId: string, id: string) {
    const goal = await this.goals.findOne({ _id: this.id(id), userId: this.id(userId) });
    if (!goal) throw new NotFoundException('Không tìm thấy mục tiêu.');
    if (goal.status === 'completed' || goalProgress(goal).reached) {
      throw new ConflictException('Mục tiêu đã hoàn thành và đã được khóa.');
    }
    return goal;
  }

  private changed(): never {
    throw new ConflictException('Tiến độ vừa thay đổi. Hãy tải lại trước khi ghi nhận.');
  }

  // Save against the version that was checked, so concurrent updates cannot bypass the lock.
  private async save(goal: HydratedDocument<Goal>) {
    const result = goalProgress(goal);
    if (result.balances.some(value => !Number.isFinite(value) || Math.abs(value) > maxGoalAmount)) {
      throw new BadRequestException('Kết quả vượt giới hạn cho phép.');
    }
    if (result.reached) goal.status = 'completed';
    try {
      return await goal.save();
    } catch (error) {
      if (error instanceof MongooseError.VersionError || error instanceof MongooseError.DocumentNotFoundError) this.changed();
      throw error;
    }
  }

  async update(userId: string, id: string, dto: UpdateGoalDto) {
    const goal = await this.editable(userId, id);
    goal.set(dto);
    this.validate(goal);
    return this.save(goal);
  }

  async remove(userId: string, id: string) {
    const goal = await this.editable(userId, id);
    const result = await this.goals.deleteOne({ _id: goal._id, userId: goal.userId, __v: goal.__v });
    if (!result.deletedCount) this.changed();
    return { deleted: true };
  }

  async addEntry(userId: string, id: string, dto: GoalEntryDto) {
    if (!validDate(dto.date) || !(dto.amount > 0)) throw new BadRequestException('Ngày hoặc số liệu không hợp lệ.');
    const goal = await this.editable(userId, id);
    const { expectedTotal, ...entry } = dto;
    if (expectedTotal !== undefined && expectedTotal !== goalProgress(goal).total) this.changed();
    goal.entries.push({ ...entry, note: entry.note ?? '', _id: new Types.ObjectId() });
    return this.save(goal);
  }

  async removeEntry(userId: string, id: string, entryId: string) {
    const goal = await this.editable(userId, id);
    const entry = this.id(entryId);
    const index = goal.entries.findIndex(item => item._id.equals(entry));
    if (index < 0) throw new NotFoundException('Không tìm thấy lần ghi nhận.');
    goal.entries.splice(index, 1);
    return this.save(goal);
  }
}
