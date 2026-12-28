import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { Task, TaskSchema } from './schemas/task.schema';
import { DailyPlan, DailyPlanSchema, TaskGroup, TaskGroupSchema } from './schemas/task-group.schema';
import { TaskGroupsService } from './task-groups.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Task.name, schema: TaskSchema },
      { name: TaskGroup.name, schema: TaskGroupSchema },
      { name: DailyPlan.name, schema: DailyPlanSchema },
    ]),
  ],
  controllers: [TasksController],
  providers: [TasksService, TaskGroupsService],
  exports: [TasksService],
})
export class TasksModule {}
