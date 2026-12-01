import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema()
export class Certificate {
  @Prop({ type: Types.ObjectId, required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, enum: ['gold', 'diamond'], required: true })
  kind: 'gold' | 'diamond';

  @Prop({ required: true })
  period: string;

  @Prop({ required: true })
  startDate: string;

  @Prop({ required: true })
  endDate: string;

  @Prop({ required: true })
  earnedOn: string;

  @Prop({ required: true })
  tasks: number;

  @Prop({ required: true })
  checkIns: number;

  @Prop({ required: true })
  goldWeeks: number;
}

export const CertificateSchema = SchemaFactory.createForClass(Certificate);
CertificateSchema.index({ userId: 1, kind: 1, period: 1 }, { unique: true });
