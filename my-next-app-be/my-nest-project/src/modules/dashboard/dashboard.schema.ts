import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema()
export class AppItem {
  _id: Types.ObjectId;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  url: string;
}

const AppItemSchema = SchemaFactory.createForClass(AppItem);

@Schema()
export class DashboardGroup {
  _id: Types.ObjectId;

  @Prop({ required: true })
  categoryName: string;

  @Prop({ type: [AppItemSchema], default: [] })
  apps: Types.DocumentArray<AppItem>;
}

const DashboardGroupSchema = SchemaFactory.createForClass(DashboardGroup);

// A single document per account lets a move update both groups atomically.
@Schema({ collection: 'personal_dashboards', timestamps: true, optimisticConcurrency: true })
export class Dashboard {
  _id: Types.ObjectId;

  @Prop({ type: [DashboardGroupSchema], default: [] })
  groups: Types.DocumentArray<DashboardGroup>;
}

export const DashboardSchema = SchemaFactory.createForClass(Dashboard);
