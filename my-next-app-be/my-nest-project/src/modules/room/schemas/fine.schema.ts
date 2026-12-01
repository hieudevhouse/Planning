import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type FineDocument = Fine & Document;

export enum FineSourceType {
  CHORE = 'chore',
  BED_FOLDING = 'bed_folding',
}

@Schema({ timestamps: true })
export class Fine {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  reason: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true, index: true })
  date: string; // YYYY-MM-DD

  @Prop({ type: String, enum: FineSourceType, required: true })
  sourceType: FineSourceType;

  @Prop({ type: Types.ObjectId, required: true })
  sourceId: Types.ObjectId;

  @Prop({ default: false })
  paid: boolean;

  @Prop({ type: Date, default: null })
  paidAt: Date | null;

  // PayOS fields
  @Prop({ type: Number, default: null })
  payosOrderCode: number | null;

  @Prop({ type: String, default: null })
  payosPaymentLinkId: string | null;

  @Prop({ type: String, default: null })
  payosQrCode: string | null;

  @Prop({ type: String, default: null })
  payosCheckoutUrl: string | null;
}

export const FineSchema = SchemaFactory.createForClass(Fine);
FineSchema.index({ userId: 1, paid: 1 });
FineSchema.index({ payosOrderCode: 1 });
