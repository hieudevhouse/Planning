import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
}

export enum UserStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  BLOCKED = 'blocked',
}

@Schema({ timestamps: true })
export class User extends Document {
  @Prop({ required: true, unique: true, lowercase: true })
  email: string;

  @Prop({ required: true })
  name: string;

  // Legacy hashes remain readable by database migrations only.
  @Prop({ type: String, select: false })
  password?: string;

  @Prop({ type: String, select: false })
  googleSub?: string;

  @Prop()
  description?: string;

  @Prop({ type: String, enum: UserRole, default: UserRole.USER })
  role: UserRole;

  @Prop({ type: String, enum: UserStatus, default: UserStatus.ACTIVE })
  status: UserStatus;
}

export const UserSchema = SchemaFactory.createForClass(User);
UserSchema.index({ googleSub: 1 }, { unique: true, sparse: true });
UserSchema.set('toJSON', {
  transform(_doc, result) {
    const { password: _password, googleSub: _googleSub, ...user } = result;
    return user;
  },
});
