import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { ActivityAction } from '../../common/enums/activity.enum';

export type ActivityDocument = HydratedDocument<Activity>;

@Schema({ timestamps: true })
export class Activity {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', required: true, index: true })
  actor: Types.ObjectId;

  @Prop({ enum: Object.values(ActivityAction), required: true, index: true })
  action: ActivityAction;

  @Prop({ required: true })
  entityType: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, required: true, index: true })
  entityId: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'Project', index: true })
  project?: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.Mixed })
  metadata?: Record<string, unknown>;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
ActivitySchema.index({ project: 1, createdAt: -1 });
ActivitySchema.index({ actor: 1, createdAt: -1 });
