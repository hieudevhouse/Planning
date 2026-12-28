import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ timestamps: true, optimisticConcurrency: true })
export class Goal {
  @Prop({ enum: ['initial', 'added'] }) plan?: string;
  @Prop({ type: [{ _id: false, name: { type: String, required: true, trim: true, maxlength: 100 }, target: { type: Number, required: true, min: 0.000001 } }], default: [] })
  milestones: { name: string; target: number }[];
  @Prop({ type: Types.ObjectId, required: true, index: true }) userId: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 200 }) name: string;
  @Prop({ default: '', maxlength: 2000 }) description: string;
  @Prop({ required: true, enum: ['finance', 'career', 'learning', 'health', 'personal', 'business', 'other'] }) category: string;
  @Prop({ required: true, enum: ['yearly', 'monthly'] }) period: string;
  @Prop({ required: true }) startDate: string;
  @Prop({ required: true }) deadline: string;
  @Prop({ required: true, min: 0.000001 }) target: number;
  @Prop({ required: true, trim: true, maxlength: 30 }) unit: string;
  @Prop({ default: 'medium', enum: ['low', 'medium', 'high'] }) priority: string;
  @Prop({ default: 'active', enum: ['active', 'paused', 'completed'] }) status: string;
  @Prop({ type: [{
    operation: { type: String, default: 'add', enum: ['add', 'subtract', 'multiply', 'divide'] },
    amount: { type: Number, required: true, min: 0.000001 },
    date: { type: String, required: true },
    note: { type: String, default: '', maxlength: 500 },
  }], default: [] })
  entries: { _id: Types.ObjectId; operation?: string; amount: number; date: string; note: string }[];
}
export const GoalSchema = SchemaFactory.createForClass(Goal);
GoalSchema.index({ userId: 1, period: 1, startDate: 1 });
