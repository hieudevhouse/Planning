// src/statistics/schemas/check-in.schema.ts
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CheckInDocument = CheckIn & Document;

@Schema({ timestamps: true })
export class CheckIn {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, index: true })
  date: string; // Format: YYYY-MM-DD

  @Prop({ default: Date.now })
  createdAt: Date;
}

export const CheckInSchema = SchemaFactory.createForClass(CheckIn);

// Unique index để đảm bảo mỗi user chỉ check-in 1 lần/ngày
CheckInSchema.index({ userId: 1, date: 1 }, { unique: true });