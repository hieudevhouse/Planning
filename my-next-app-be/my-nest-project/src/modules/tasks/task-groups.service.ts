import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, mongo } from 'mongoose';
import { SaveTaskGroupDto } from './dto/task-group.dto';
import { DailyPlan, TaskGroup, TaskGroupItem } from './schemas/task-group.schema';
import { planningDay } from '../../common/planning-time';
import { TasksService } from './tasks.service';

@Injectable()
export class TaskGroupsService {
  constructor(
    @InjectModel(TaskGroup.name) private readonly model: Model<TaskGroup>,
    @InjectModel(DailyPlan.name) private readonly plans: Model<DailyPlan>,
    private readonly tasks: TasksService,
  ) {}

  async list(userId: string) {
    const [groups, plan] = await Promise.all([
      this.model.find({ userId }).sort({ name: 1 }).lean(),
      this.plans.findById(userId).lean(),
    ]);
    const selected = plan?.groupId === undefined
      ? groups.find(group => /^(default|defaul|mặc định)$/iu.test(group.name))?._id
      : plan.groupId;
    return groups.map(group => ({ ...group, isDefault: group._id.equals(selected ?? null) }));
  }

  async setDefault(userId: string, id: string | null) {
    const groupId = id === null ? null : (await this.findGroup(userId, id))._id;
    await this.plans.updateOne({ _id: userId }, { $set: { groupId } }, { upsert: true });
    return this.list(userId);
  }

  async today(userId: string) {
    const date = planningDay();
    const tasks = await this.tasks.findAll(userId, { date });
    if (tasks.length) return { tasks };
    const plan = await this.plans.findById(userId).lean();
    if (plan?.lastApplied === date || plan?.groupId === null) return { tasks };
    const filter = plan?.groupId ? { _id: plan.groupId } : { name: /^(default|defaul|mặc định)$/iu };
    const group = await this.model.findOne({ userId, ...filter }).sort({ name: 1 }).lean();
    if (!group?.tasks.length) return { tasks };
    const result = await this.tasks.scheduleCopies(userId, date,
      group.tasks.map(task => ({ ...task, group: group.name })), true);
    // Keep an intentionally cleared day empty, even after switching groups or devices.
    if (result.copied.length || result.existing.length) {
      await this.plans.updateOne({ _id: userId }, {
        $max: { lastApplied: date }, $setOnInsert: { groupId: group._id },
      }, { upsert: true });
    }
    return { tasks: await this.tasks.findAll(userId, { date }), applied: result.copied.length ? group.name : undefined };
  }

  async save(userId: string, dto: SaveTaskGroupDto, id?: string) {
    const group = id ? await this.findGroup(userId, id) : new this.model({ userId });
    const oldIds = new Set(group.tasks.map(task => task._id.toString()));
    group.name = dto.name.trim();
    group.tasks = dto.tasks.map(({ _id, name, start, duration, priority, note }) => ({
      _id: _id && oldIds.delete(_id) ? new Types.ObjectId(_id) : new Types.ObjectId(),
      name: name.trim(), start, duration, priority: priority ?? 'medium', note: note?.trim() ?? '',
    }));
    this.validateSchedule(group.tasks);
    try {
      return await group.save();
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === 11000) {
        throw new ConflictException('Bạn đã có nhóm mang tên này.');
      }
      throw error;
    }
  }

  async apply(userId: string, id: string, date: string) {
    const group = await this.findGroup(userId, id);
    return this.tasks.scheduleCopies(userId, date, group.tasks.map(task => ({
      _id: task._id, name: task.name, start: task.start, duration: task.duration,
      priority: task.priority, note: task.note, group: group.name,
    })));
  }

  private async findGroup(userId: string, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Mã nhóm không hợp lệ.');
    const group = await this.model.findOne({ _id: id, userId }).exec();
    if (!group) throw new NotFoundException('Không tìm thấy nhóm công việc.');
    return group;
  }

  private validateSchedule(tasks: TaskGroupItem[]) {
    tasks.sort((a, b) => a.start - b.start);
    let previousEnd = 0;
    for (const task of tasks) {
      if (!task.name) throw new BadRequestException('Nhập tên cho từng công việc trong nhóm.');
      const start = Math.round(task.start * 60);
      const end = Math.round((task.start + task.duration) * 60);
      if (end > 1440) throw new BadRequestException(`Công việc "${task.name}" phải kết thúc trước hoặc đúng 24:00.`);
      if (start < previousEnd) throw new BadRequestException(`Công việc "${task.name}" trùng giờ với một việc khác trong nhóm.`);
      previousEnd = end;
    }
  }
}
