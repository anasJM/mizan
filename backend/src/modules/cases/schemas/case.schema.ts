import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Client } from '../../clients/schemas/client.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import { CASE_STATUSES, CASE_TYPES, type CaseStatus, type CaseType } from '../cases.types.js';

/**
 * A deadline (échéance) of a case. `dueDate` is a calendar day stored at 12:00 UTC
 * (see deadline-dates.ts), so it shows as the same day in every time zone we serve.
 */
@Schema({ timestamps: false })
export class Deadline {
  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ required: true })
  dueDate: Date;

  @Prop({ required: true, default: false })
  done: boolean;

  @Prop()
  doneAt?: Date;
}

export type DeadlineDocument = HydratedDocument<Deadline>;
export const DeadlineSchema = SchemaFactory.createForClass(Deadline);

/**
 * A case (dossier) of one client. Only admins and the assigned lawyers and
 * assistants can see it (CaseAccessService). Archived, never deleted.
 */
@Schema({ timestamps: true })
export class Case {
  // e.g. DOS-2026-0001, from the counters collection (CasesService.nextReference).
  @Prop({ required: true, unique: true })
  reference: string;

  @Prop({ required: true, trim: true })
  title: string;

  @Prop({ trim: true })
  description?: string;

  // Set at creation, never changed.
  @Prop({
    required: true,
    type: MongooseSchema.Types.ObjectId,
    ref: Client.name,
  })
  client: Types.ObjectId;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: User.name }],
    default: [],
  })
  assignedLawyers: Types.ObjectId[];

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: User.name }],
    default: [],
  })
  assignedAssistants: Types.ObjectId[];

  @Prop({ required: true, enum: CASE_TYPES, type: String })
  type: CaseType;

  @Prop({ required: true, enum: CASE_STATUSES, type: String, default: 'OPEN' })
  status: CaseStatus;

  // The status before archiving, restored by unarchive.
  @Prop({ enum: CASE_STATUSES, type: String })
  previousStatus?: CaseStatus;

  @Prop({ trim: true })
  court?: string;

  @Prop({ trim: true })
  opposingParty?: string;

  // Embedded: always read with the case, and covered by the case's access rule.
  @Prop({ type: [DeadlineSchema], default: [] })
  deadlines: Types.DocumentArray<DeadlineDocument>;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: User.name })
  createdBy: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

export type CaseDocument = HydratedDocument<Case>;
export const CaseSchema = SchemaFactory.createForClass(Case);

// Access checks look cases up by assignee; lists sort by last update.
CaseSchema.index({ assignedLawyers: 1 });
CaseSchema.index({ assignedAssistants: 1 });
CaseSchema.index({ client: 1, updatedAt: -1 });
CaseSchema.index({ status: 1, updatedAt: -1 });
