import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Case } from '../../cases/schemas/case.schema.js';
import { LegalDocument } from '../../documents/schemas/legal-document.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import { EVENT_TYPES, type EventType } from '../events.types.js';

/**
 * A hearing, meeting or reminder (collection `events`; the class isn't called Event because
 * JavaScript already has one). With a case, it's visible to the people who can see that case and
 * nobody else; without one, to its creator, its participants and admins.
 */
@Schema({ timestamps: true, collection: 'events' })
export class CalendarEvent {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true, enum: EVENT_TYPES, type: String })
  type: EventType;

  @Prop({ required: true })
  start: Date;

  @Prop()
  end?: Date;

  @Prop({ trim: true })
  location?: string;

  // Chosen at creation, never changed: moving an event would change who can see it.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Case.name })
  case?: Types.ObjectId;

  // The document whose AI-found date became this event. Same case as the event, set at creation only.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: LegalDocument.name })
  sourceDocument?: Types.ObjectId;

  @Prop({ type: [{ type: MongooseSchema.Types.ObjectId, ref: User.name }], default: [] })
  participants: Types.ObjectId[];

  // Sent by NotificationScheduler; hearings also get one 7 days and 1 day before.
  @Prop()
  reminderMinutesBefore?: number;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: User.name })
  createdBy: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

export type CalendarEventDocument = HydratedDocument<CalendarEvent>;
export const CalendarEventSchema = SchemaFactory.createForClass(CalendarEvent);

// One per way to see an event (its case, its creator, its participants), then by date.
CalendarEventSchema.index({ case: 1, start: 1 });
CalendarEventSchema.index({ createdBy: 1, start: 1 });
CalendarEventSchema.index({ participants: 1, start: 1 });
// The reminders look at everyone's next events.
CalendarEventSchema.index({ start: 1 });
