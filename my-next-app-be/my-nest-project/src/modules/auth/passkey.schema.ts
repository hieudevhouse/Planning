import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ timestamps: true })
export class Passkey {
  @Prop({ required: true, index: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true, unique: true })
  credentialId: string;

  @Prop({ required: true, type: Buffer })
  publicKey: Buffer;

  @Prop({ required: true })
  counter: number;

  @Prop({ type: [String] })
  transports: string[];

  @Prop({ required: true, maxlength: 60 })
  name: string;

  createdAt: Date;

  @Prop()
  lastUsedAt?: Date;
}

export const PasskeySchema = SchemaFactory.createForClass(Passkey);

@Schema({ versionKey: false })
export class PasskeyChallenge {
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ required: true })
  challenge: string;

  @Prop({ required: true, enum: ['register', 'login'] })
  purpose: string;

  @Prop({ type: Types.ObjectId })
  userId?: Types.ObjectId;

  @Prop()
  name?: string;

  @Prop({ required: true, expires: 0 })
  expiresAt: Date;
}

export const PasskeyChallengeSchema = SchemaFactory.createForClass(PasskeyChallenge);
