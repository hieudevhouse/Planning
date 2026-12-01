import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ChoreAssignmentDocument = ChoreAssignment & Document;

export enum TaskType {
  CLEANING = 'cleaning',
  COOKING = 'cooking',
}

export enum TaskStatus {
  PENDING = 'pending',
  COMPLETED = 'completed',
  OVERDUE = 'overdue',
}

@Schema({ _id: false })
export class ChoreTask {
  @Prop({ type: String, enum: TaskType, required: true })
  type: TaskType;

  @Prop({ default: false })
  completed: boolean;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;
}

export const ChoreTaskSchema = SchemaFactory.createForClass(ChoreTask);

@Schema({ timestamps: true })
export class ChoreAssignment {
  @Prop({ required: true, index: true })
  date: string; // YYYY-MM-DD

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  assignedUserId: Types.ObjectId;

  // dayIndex dùng để tính xoay vòng (0, 1, 2...)
  @Prop({ required: true })
  dayIndex: number;

  @Prop({ type: [ChoreTaskSchema], default: [] })
  tasks: ChoreTask[];

  // true nếu đã qua deadline mà có task chưa xong
  @Prop({ default: false })
  isOverdue: boolean;

  // true nếu đã tạo fine record rồi
  @Prop({ default: false })
  fineCreated: boolean;
}

export const ChoreAssignmentSchema =
  SchemaFactory.createForClass(ChoreAssignment);

ChoreAssignmentSchema.index({ assignedUserId: 1, date: 1 });
