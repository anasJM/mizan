import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { User } from '../../users/schemas/user.schema.js';
import {
  CLIENT_STATUSES,
  CLIENT_TYPES,
  type ClientStatus,
  type ClientType,
} from '../clients.types.js';

/**
 * A client of the firm: a person (first + last name, CIN) or a company
 * (company name, ICE, optional legal representative in first + last name).
 * Shared by the whole firm. Archived, never deleted.
 */
@Schema({ timestamps: true })
export class Client {
  @Prop({ required: true, enum: CLIENT_TYPES, type: String })
  type: ClientType;

  // Required for a PERSON (checked in ClientsService); the representative for a COMPANY.
  @Prop({ trim: true })
  firstName?: string;

  @Prop({ trim: true })
  lastName?: string;

  // Required for a COMPANY (checked in ClientsService).
  @Prop({ trim: true })
  companyName?: string;

  // Moroccan national ID card number (persons only).
  @Prop({ trim: true, uppercase: true })
  cin?: string;

  // Moroccan company identifier, 15 digits (companies only).
  @Prop({ trim: true })
  ice?: string;

  @Prop({ trim: true, lowercase: true })
  email?: string;

  @Prop({ trim: true })
  phone?: string;

  @Prop({ trim: true })
  address?: string;

  @Prop({ trim: true })
  city?: string;

  @Prop({ trim: true })
  notes?: string;

  @Prop({ required: true, enum: CLIENT_STATUSES, type: String, default: 'ACTIVE' })
  status: ClientStatus;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: User.name })
  createdBy: Types.ObjectId;

  createdAt: Date;
  updatedAt: Date;
}

export type ClientDocument = HydratedDocument<Client>;
export const ClientSchema = SchemaFactory.createForClass(Client);

// Unique only when the field is set: many clients have no CIN or ICE.
ClientSchema.index(
  { cin: 1 },
  { unique: true, partialFilterExpression: { cin: { $type: 'string' } } },
);
ClientSchema.index(
  { ice: 1 },
  { unique: true, partialFilterExpression: { ice: { $type: 'string' } } },
);
ClientSchema.index({ status: 1, updatedAt: -1 });
