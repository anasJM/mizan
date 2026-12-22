import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { EVENT_TYPES, type EventType } from '../../calendar/events.types.js';
import { Case } from '../../cases/schemas/case.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import { KEEP_DAYS, NOTIFICATION_TYPES, type NotificationType } from '../notifications.types.js';

@Schema({ _id: false })
export class NotificationDetailsDoc {
  @Prop({ required: true })
  title: string;

  @Prop({ enum: EVENT_TYPES, type: String })
  eventType?: EventType;

  @Prop()
  start?: Date;

  // YYYY-MM-DD
  @Prop()
  dueDate?: string;
}
const NotificationDetailsSchema = SchemaFactory.createForClass(NotificationDetailsDoc);

/** One line of one person's bell. */
@Schema({ timestamps: { createdAt: true, updatedAt: false } })
export class Notification {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: User.name })
  user: Types.ObjectId;

  @Prop({ required: true, enum: NOTIFICATION_TYPES, type: String })
  type: NotificationType;

  // e.g. "event:<id>:<start>:1440" (see due-reminders.ts).
  @Prop({ required: true })
  key: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId })
  entityId: Types.ObjectId;

  // Hides it from someone who lost access to the case.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Case.name })
  case?: Types.ObjectId;

  @Prop({ required: true, type: NotificationDetailsSchema })
  details: NotificationDetailsDoc;

  @Prop()
  readAt?: Date;

  createdAt: Date;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);

// Never the same reminder twice, even when two instances run during a Render deploy.
NotificationSchema.index({ user: 1, key: 1 }, { unique: true });
NotificationSchema.index({ user: 1, createdAt: -1 });
NotificationSchema.index({ entityId: 1 });
// A "TTL" index: MongoDB removes the document this long after `createdAt`.
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: KEEP_DAYS * 86_400 });
