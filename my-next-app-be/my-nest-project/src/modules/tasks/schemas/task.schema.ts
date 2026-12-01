import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type TaskDocument = Task & Document<Types.ObjectId>;

@Schema({ timestamps: true })
export class Task {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 200 })
  name: string;

  @Prop({ required: true, index: true })
  date: string; // Format: YYYY-MM-DD

  @Prop({ required: true, min: 0, max: 1439 / 60 })
  start: number; // Giờ bắt đầu, độ chính xác một phút.

  @Prop({ required: true, min: 1 / 60, max: 24 })
  duration: number; // Thời lượng lưu theo giờ.

  @Prop({ 
    type: String, 
    enum: ['low', 'medium', 'high'], 
    default: 'medium' 
  })
  priority: string;

  @Prop({ default: '', trim: true, maxlength: 1000 })
  note: string;

  @Prop({ type: String, default: '', trim: true, maxlength: 60 })
  group?: string;

  @Prop({ type: Types.ObjectId })
  copiedFrom?: Types.ObjectId;

  @Prop({ default: false, index: true })
  completed: boolean;

  @Prop()
  completedAt?: Date;

  @Prop({ default: Date.now })
  createdAt: Date;

  @Prop({ default: Date.now })
  updatedAt: Date;
}

export const TaskSchema = SchemaFactory.createForClass(Task);

// Compound index cho query hiệu quả
TaskSchema.index({ userId: 1, date: 1 });
TaskSchema.index({ userId: 1, completed: 1 });
TaskSchema.index({ userId: 1, date: 1, start: 1 });
TaskSchema.index(
  { userId: 1, date: 1, copiedFrom: 1 },
  { unique: true, partialFilterExpression: { copiedFrom: { $type: 'objectId' } } },
);

// ✅ Validate start + duration không vượt quá 24h
// Cách 1: Throw error trực tiếp (Mongoose sẽ catch)
TaskSchema.pre('save', function() {
  if (Math.round((this.start + this.duration) * 60) > 1440) {
    throw new Error('Task cannot extend beyond 24:00 (start + duration > 24)');
  }
});
