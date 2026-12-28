import { 
  Injectable, 
  NotFoundException, 
  BadRequestException,
  ForbiddenException
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, mongo } from 'mongoose';
import { Task, TaskDocument } from './schemas/task.schema';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { QueryTaskDto } from './dto/query-task.dto';
import { ApplyTaskGroupDto } from './dto/apply-task-group.dto';
import { CopyTasksDto } from './dto/task-group.dto';

type ScheduleSource = Pick<Task, 'name' | 'start' | 'duration' | 'priority' | 'note' | 'group'> & { _id: Types.ObjectId };

@Injectable()
export class TasksService {
  constructor(
    @InjectModel(Task.name) private taskModel: Model<TaskDocument>,
  ) {}

  async create(userId: string, createTaskDto: CreateTaskDto): Promise<TaskDocument> {
    // Validate date format
    if (!this.isValidDate(createTaskDto.date)) {
      throw new BadRequestException('Invalid date format');
    }

    // ✅ Validate start + duration không vượt 24h
    if (Math.round((createTaskDto.start + createTaskDto.duration) * 60) > 1440) {
      throw new BadRequestException('Task cannot extend beyond 24:00');
    }

    // Kiểm tra xung đột thời gian
    const hasConflict = await this.checkTimeConflict(
      userId,
      createTaskDto.date,
      createTaskDto.start,
      createTaskDto.duration,
    );

    if (hasConflict) {
      throw new BadRequestException('Time slot is already occupied');
    }

    const task = new this.taskModel({
      ...createTaskDto,
      group: createTaskDto.group?.trim() ?? '',
      userId: new Types.ObjectId(userId),
      completed: false, // ✅ Luôn tạo với completed = false
    });

    return task.save();
  }

  async applyGroup(userId: string, { sourceDate, group }: ApplyTaskGroupDto) {
    if (!this.isValidDate(sourceDate)) {
      throw new BadRequestException('Ngày nguồn không hợp lệ.');
    }
    const nextDate = new Date(sourceDate + 'T00:00:00.000Z');
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    const date = nextDate.toISOString().slice(0, 10);
    if (!this.isValidDate(date)) throw new BadRequestException('Ngày kế tiếp không hợp lệ.');

    const owner = new Types.ObjectId(userId);
    const groupName = group.trim();
    const source = await this.taskModel.find({ userId: owner, date: sourceDate, group: groupName }).sort({ start: 1 }).exec();
    if (!source.length) throw new NotFoundException('Ngày nguồn chưa có công việc trong nhóm này.');
    return this.scheduleCopies(userId, date, source);
  }

  async copyTasks(userId: string, { sourceDate, date, taskIds }: CopyTasksDto) {
    if (!this.isValidDate(sourceDate) || !this.isValidDate(date) || sourceDate >= date) {
      throw new BadRequestException('Ngày nguồn phải hợp lệ và trước ngày đích.');
    }
    const source = await this.taskModel.find({
      userId: new Types.ObjectId(userId),
      date: sourceDate,
      _id: { $in: taskIds.map(id => new Types.ObjectId(id)) },
    }).sort({ start: 1 }).exec();
    if (source.length !== taskIds.length) {
      throw new NotFoundException('Một số công việc đã chọn không còn ở ngày nguồn.');
    }
    return this.scheduleCopies(userId, date, source);
  }

  async scheduleCopies(userId: string, date: string, source: ScheduleSource[], onlyIfEmpty = false) {
    if (!this.isValidDate(date)) throw new BadRequestException('Ngày đích không hợp lệ.');
    const owner = new Types.ObjectId(userId);
    const destination = await this.taskModel.find({ userId: owner, date }).exec();
    const copied: string[] = [];
    const existing: string[] = [];
    const conflicts: string[] = [];
    if (onlyIfEmpty && destination.length) return { date, copied, existing, conflicts };

    for (const task of source) {
      const alreadyScheduled = destination.some(item =>
        item.copiedFrom?.equals(task._id)
        || (item.name === task.name && item.start === task.start && item.duration === task.duration),
      );
      if (alreadyScheduled) {
        existing.push(task.name);
        continue;
      }

      const identity = { userId: owner, date, copiedFrom: task._id };
      if (Math.round((task.start + task.duration) * 60) > 1440) {
        conflicts.push(task.name);
        continue;
      }
      if (await this.checkTimeConflict(userId, date, task.start, task.duration)) {
        (await this.taskModel.exists(identity) ? existing : conflicts).push(task.name);
        continue;
      }

      try {
        // A retry must not change a copied task that the user has edited or completed.
        const result = await this.taskModel.updateOne(identity, {
          $setOnInsert: {
            ...identity, name: task.name, group: task.group ?? '', start: task.start,
            duration: task.duration, priority: task.priority, note: task.note, completed: false,
            createdAt: new Date(), updatedAt: new Date(),
          },
        }, { upsert: true, runValidators: true, timestamps: false }).exec();
        (result.upsertedCount ? copied : existing).push(task.name);
      } catch (error) {
        if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) throw error;
        existing.push(task.name);
      }
    }

    return { date, copied, existing, conflicts };
  }

  async findAll(userId: string, query: QueryTaskDto): Promise<TaskDocument[]> {
    const filter: any = { userId: new Types.ObjectId(userId) };

    // Filter theo ngày cụ thể
    if (query.date) {
      filter.date = query.date;
    }

    // Filter theo khoảng thời gian
    if (query.startDate && query.endDate) {
      filter.date = {
        $gte: query.startDate,
        $lte: query.endDate,
      };
    } else if (query.startDate) {
      filter.date = { $gte: query.startDate };
    } else if (query.endDate) {
      filter.date = { $lte: query.endDate };
    }

    // Filter theo trạng thái hoàn thành
    if (query.completed !== undefined) {
      filter.completed = query.completed;
    }

    // Filter theo priority
    if (query.priority) {
      filter.priority = query.priority;
    }

    return this.taskModel
      .find(filter)
      .sort({ date: 1, start: 1 })
      .exec();
  }

  async findByMonth(userId: string, year: number, month: number): Promise<Record<string, TaskDocument[]>> {
    // ✅ Validate year và month
    if (year < 1900 || year > 2100) {
      throw new BadRequestException('Invalid year');
    }
    if (month < 1 || month > 12) {
      throw new BadRequestException('Invalid month (must be 1-12)');
    }

    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const endDate = `${year}-${String(month).padStart(2, '0')}-${lastDay}`;

    const tasks = await this.taskModel
      .find({
        userId: new Types.ObjectId(userId),
        date: { $gte: startDate, $lte: endDate },
      })
      .sort({ date: 1, start: 1 })
      .exec();

    // Group tasks by date
    const tasksByDate: Record<string, TaskDocument[]> = {};
    tasks.forEach((task) => {
      if (!tasksByDate[task.date]) {
        tasksByDate[task.date] = [];
      }
      tasksByDate[task.date].push(task);
    });

    return tasksByDate;
  }

  async getYear(userId: string, year: number) {
    if (year < 1900 || year > 2100) throw new BadRequestException('Năm không hợp lệ.');

    const totals = await this.taskModel.aggregate<{ _id: number; total: number; completed: number }>([
      { $match: { userId: new Types.ObjectId(userId), date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` } } },
      { $group: {
        _id: { $toInt: { $substrBytes: ['$date', 5, 2] } },
        total: { $sum: 1 },
        completed: { $sum: { $cond: [{ $eq: ['$completed', true] }, 1, 0] } },
      } },
    ]);
    return Array.from({ length: 12 }, (_, index) => {
      const month = index + 1;
      const item = totals.find(item => item._id === month);
      return { month, total: item?.total ?? 0, completed: item?.completed ?? 0 };
    });
  }

  async findOne(userId: string, taskId: string): Promise<TaskDocument> {
    if (!Types.ObjectId.isValid(taskId)) {
      throw new BadRequestException('Invalid task ID');
    }

    const task = await this.taskModel.findById(taskId).exec();

    if (!task) {
      throw new NotFoundException('Task not found');
    }

    // Kiểm tra quyền sở hữu
    if (task.userId.toString() !== userId) {
      throw new ForbiddenException('You do not have permission to access this task');
    }

    return task;
  }

  async update(
    userId: string,
    taskId: string,
    updateTaskDto: UpdateTaskDto,
  ): Promise<TaskDocument> {
    const task = await this.findOne(userId, taskId);

    // ✅ Validate date format nếu có update
    if (updateTaskDto.date !== undefined && !this.isValidDate(updateTaskDto.date)) {
      throw new BadRequestException('Invalid date format');
    }

    // ✅ Validate start + duration
    const newStart = updateTaskDto.start ?? task.start;
    const newDuration = updateTaskDto.duration ?? task.duration;
    if (Math.round((newStart + newDuration) * 60) > 1440) {
      throw new BadRequestException('Task cannot extend beyond 24:00');
    }

    // Nếu cập nhật thời gian, kiểm tra xung đột
    if (
      updateTaskDto.date !== undefined ||
      updateTaskDto.start !== undefined ||
      updateTaskDto.duration !== undefined
    ) {
      const date = updateTaskDto.date || task.date;

      const hasConflict = await this.checkTimeConflict(
        userId,
        date,
        newStart,
        newDuration,
        taskId, // exclude current task
      );

      if (hasConflict) {
        throw new BadRequestException('Time slot is already occupied');
      }
    }

    Object.assign(task, updateTaskDto);
    if (updateTaskDto.group !== undefined) task.group = updateTaskDto.group?.trim() ?? '';
    task.updatedAt = new Date();

    return task.save();
  }

  async toggleComplete(userId: string, taskId: string): Promise<TaskDocument> {
    const task = await this.findOne(userId, taskId);
    const updated = await this.taskModel.findOneAndUpdate({ _id: task._id, userId: task.userId }, [
      { $set: {
        completed: { $not: ['$completed'] },
        completedAt: { $cond: ['$completed', '$$REMOVE', '$$NOW'] },
      } },
    ], { returnDocument: 'after', updatePipeline: true });
    if (!updated) throw new NotFoundException('Task not found');
    return updated;
  }

  async remove(userId: string, taskId: string): Promise<void> {
    const task = await this.findOne(userId, taskId);
    await this.taskModel.deleteOne({ _id: task._id }).exec();
  }

  async removeCompleted(userId: string): Promise<{ deletedCount: number }> {
    const result = await this.taskModel.deleteMany({
      userId: new Types.ObjectId(userId),
      completed: true,
    }).exec();

    return { deletedCount: result.deletedCount };
  }

  async getStatistics(userId: string, date?: string) {
    // ✅ Validate date format nếu có
    if (date && !this.isValidDate(date)) {
      throw new BadRequestException('Invalid date format');
    }

    const filter: any = { userId: new Types.ObjectId(userId) };
    if (date) {
      filter.date = date;
    }

    const [total, completed, byPriority] = await Promise.all([
      this.taskModel.countDocuments(filter),
      this.taskModel.countDocuments({ ...filter, completed: true }),
      this.taskModel.aggregate([
        { $match: filter },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
    ]);

    const priorityStats = {
      low: 0,
      medium: 0,
      high: 0,
    };

    byPriority.forEach((item) => {
      priorityStats[item._id] = item.count;
    });

    return {
      total,
      completed,
      incomplete: total - completed,
      byPriority: priorityStats,
    };
  }

  // Helper: Kiểm tra date hợp lệ
  private isValidDate(dateString: string): boolean {
    const regex = /^\d{4}-\d{2}-\d{2}$/;
    if (!regex.test(dateString)) return false;

    const date = new Date(dateString + 'T00:00:00.000Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === dateString;
  }

  // ✅ Helper: Kiểm tra xung đột thời gian (FIXED LOGIC)
  private async checkTimeConflict(
    userId: string,
    date: string,
    start: number,
    duration: number,
    excludeTaskId?: string,
  ): Promise<boolean> {
    const startMinute = Math.round(start * 60);
    const endMinute = Math.round((start + duration) * 60);

    // Logic đúng: Task A overlap Task B khi:
    // A.start < B.end AND A.end > B.start
    const filter: any = {
      userId: new Types.ObjectId(userId),
      date,
      $expr: {
        $and: [
          // start < existingEnd
          { $lt: [startMinute, { $round: [{ $multiply: [{ $add: ['$start', '$duration'] }, 60] }, 0] }] },
          // endTime > existingStart
          { $gt: [endMinute, { $round: [{ $multiply: ['$start', 60] }, 0] }] }
        ]
      }
    };

    if (excludeTaskId) {
      filter._id = { $ne: new Types.ObjectId(excludeTaskId) };
    }

    const conflictingTask = await this.taskModel.findOne(filter).exec();
    return !!conflictingTask;
  }
}
