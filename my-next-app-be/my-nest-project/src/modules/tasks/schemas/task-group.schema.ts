import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema()
export class TaskGroupItem {
  _id: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 200 })
  name: string;

  @Prop({ required: true, min: 0, max: 1439 / 60 })
  start: number;

  @Prop({ required: true, min: 1 / 60, max: 24 })
  duration: number;

  @Prop({ type: String, enum: ['low', 'medium', 'high'], default: 'medium' })
  priority: string;

  @Prop({ default: '', trim: true, maxlength: 1000 })
  note: string;
}

@Schema({ timestamps: true })
export class TaskGroup {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 60 })
  name: string;

  @Prop({ type: [SchemaFactory.createForClass(TaskGroupItem)], required: true })
  tasks: TaskGroupItem[];
}

export const TaskGroupSchema = SchemaFactory.createForClass(TaskGroup);
TaskGroupSchema.index({ userId: 1, name: 1 }, { unique: true });

// One preference per account. A null group explicitly disables automatic scheduling.
@Schema({ versionKey: false })
export class DailyPlan {
  @Prop({ type: Types.ObjectId, required: true })
  _id: Types.ObjectId;

  @Prop({ type: Types.ObjectId })
  groupId?: Types.ObjectId | null;

  @Prop()
  lastApplied?: string;
}
export const DailyPlanSchema = SchemaFactory.createForClass(DailyPlan);
