import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type BedFoldingDocument = BedFolding & Document;

@Schema({ timestamps: true })
export class BedFolding {
  @Prop({ required: true, index: true })
  date: string; // YYYY-MM-DD

  // Người phải gấp chăn (người dậy muộn)
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  assignedUserId: Types.ObjectId;

  // Ai báo cáo người dậy muộn
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  reportedBy: Types.ObjectId;

  @Prop({ default: false })
  completed: boolean;

  @Prop({ type: Date, default: null })
  completedAt: Date | null;

  @Prop({ default: false })
  isOverdue: boolean;

  @Prop({ default: false })
  fineCreated: boolean;
}

export const BedFoldingSchema = SchemaFactory.createForClass(BedFolding);
BedFoldingSchema.index({ assignedUserId: 1, date: 1 });
