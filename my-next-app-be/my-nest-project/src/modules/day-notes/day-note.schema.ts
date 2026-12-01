import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ timestamps: true })
export class DayNote {
  @Prop({ type: String })
  _id: string;

  @Prop({ type: String, default: '' })
  title: string;

  @Prop({ type: String, default: '' })
  body: string;

  @Prop({ type: Number, required: true })
  version: number;

  updatedAt: Date;
}

export const DayNoteSchema = SchemaFactory.createForClass(DayNote);
