import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Client } from '../../clients/schemas/client.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import {
  ACTIVITY_ACTIONS,
  ENTITY_TYPES,
  type ActivityAction,
  type EntityType,
} from '../activity.types.js';

// A typed sub-document (no _id of its own) instead of a free-form object.
@Schema({ _id: false })
export class ActivityDetailsDoc {
  @Prop({ type: [String], default: undefined })
  fields?: string[];

  @Prop()
  from?: string;

  @Prop()
  to?: string;

  @Prop()
  label?: string;
}
const ActivityDetailsSchema = SchemaFactory.createForClass(ActivityDetailsDoc);

/** One line of the activity journal. Written by feature services, never edited. */
@Schema({ timestamps: true })
export class ActivityLog {
  @Prop({ required: true, enum: ENTITY_TYPES, type: String })
  entityType: EntityType;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId })
  entityId: Types.ObjectId;

  @Prop({ required: true, enum: ACTIVITY_ACTIONS, type: String })
  action: ActivityAction;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: User.name })
  user: Types.ObjectId;

  // Links the entry to a client's timeline (client, case and document events).
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Client.name })
  client?: Types.ObjectId;

  // Lets the history hide entries about cases the reader can't access (Day 4).
  @Prop({ type: MongooseSchema.Types.ObjectId })
  case?: Types.ObjectId;

  @Prop({ type: ActivityDetailsSchema })
  details?: ActivityDetailsDoc;

  createdAt: Date;
  updatedAt: Date;
}

export type ActivityLogDocument = HydratedDocument<ActivityLog>;
export const ActivityLogSchema = SchemaFactory.createForClass(ActivityLog);
ActivityLogSchema.index({ client: 1, createdAt: -1 });
// The latest entries of one case (case page).
ActivityLogSchema.index({ case: 1, createdAt: -1 });
// The latest entries, all clients together (dashboard).
ActivityLogSchema.index({ createdAt: -1 });
ActivityLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
