import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Case } from '../../cases/schemas/case.schema.js';
import { Client } from '../../clients/schemas/client.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_FILE_TYPES,
  PROCESSING_STATUSES,
  type DocumentCategory,
  type DocumentFileType,
  type ProcessingStatus,
} from '../documents.types.js';

/**
 * An uploaded PDF/DOCX. It always belongs to a case, so the case's access rule covers it.
 * Named LegalDocument because `Document` clashes with Mongoose's and the DOM's types;
 * the collection is still `documents`.
 *
 * No text index: keyword search uses regex (an Arabic word with its article, `الجلسة`,
 * must match `جلسة`). If one is ever added, set `language_override` to a field other than
 * `language`: MongoDB would read the Day 6 `language: 'ar'` as a text-search language and reject it.
 */
@Schema({ collection: 'documents', timestamps: true })
export class LegalDocument {
  @Prop({ required: true, trim: true })
  title: string;

  // The file name as uploaded (UTF-8, so French and Arabic names are kept).
  @Prop({ required: true })
  originalName: string;

  @Prop({ required: true, enum: DOCUMENT_FILE_TYPES, type: String })
  fileType: DocumentFileType;

  // From the detected file type, not the browser's claim.
  @Prop({ required: true })
  mimeType: string;

  @Prop({ required: true })
  size: number;

  // Cloudinary public_id of the private raw file, e.g. `mizan/documents/<id>.pdf`.
  @Prop({ required: true })
  storageId: string;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: Case.name })
  case: Types.ObjectId;

  // Copied from the case at upload (a case's client never changes).
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: Client.name })
  client: Types.ObjectId;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: User.name })
  uploadedBy: Types.ObjectId;

  // Lowercase, trimmed, no duplicates (see dto/tags.ts).
  @Prop({ type: [String], default: [] })
  tags: string[];

  // Chosen by the user, or (Day 6) by the AI when left empty.
  @Prop({ enum: DOCUMENT_CATEGORIES, type: String })
  category?: DocumentCategory;

  @Prop({ required: true, enum: PROCESSING_STATUSES, type: String, default: 'UPLOADED' })
  processingStatus: ProcessingStatus;

  // French message shown on the document page when FAILED.
  @Prop()
  processingError?: string;

  // Never sent in lists; read on purpose with `+extractedText`.
  @Prop({ select: false, default: '' })
  extractedText: string;

  @Prop({ required: true, default: 0 })
  textLength: number;

  createdAt: Date;
  updatedAt: Date;
}

export type LegalDocumentDocument = HydratedDocument<LegalDocument>;
export const LegalDocumentSchema = SchemaFactory.createForClass(LegalDocument);

// A case's documents, the newest everywhere (dashboard), and the tag filter.
LegalDocumentSchema.index({ case: 1, createdAt: -1 });
LegalDocumentSchema.index({ createdAt: -1 });
LegalDocumentSchema.index({ tags: 1 });
