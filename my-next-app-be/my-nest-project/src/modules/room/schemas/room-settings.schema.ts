import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RoomSettingsDocument = RoomSettings & Document;

@Schema({ timestamps: true })
export class RoomSettings {
  // Tiền phạt cho mỗi task công việc phòng không hoàn thành
  @Prop({ default: 10000 })
  fineAmountPerTask: number;

  // Tiền phạt cho gấp chăn
  @Prop({ default: 5000 })
  fineAmountBedFolding: number;

  // Giờ deadline (giờ, 0-23) - mặc định 22:00
  @Prop({ default: 22 })
  deadlineHour: number;

  // Ngày bắt đầu tính lịch xoay vòng (YYYY-MM-DD)
  @Prop({ required: true })
  startDate: string;

  // Thứ tự thành viên xoay vòng [userId1, userId2, userId3]
  @Prop({ type: [Types.ObjectId], ref: 'User', default: [] })
  memberOrder: Types.ObjectId[];

  // PayOS credentials (admin cấu hình)
  @Prop({ default: '' })
  payosClientId: string;

  @Prop({ default: '' })
  payosApiKey: string;

  @Prop({ default: '' })
  payosChecksumKey: string;
}

export const RoomSettingsSchema = SchemaFactory.createForClass(RoomSettings);
