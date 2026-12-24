import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Case } from '../../cases/schemas/case.schema.js';
import { Client } from '../../clients/schemas/client.schema.js';
import { User } from '../../users/schemas/user.schema.js';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_FILE_TYPES,
  DOCUMENT_LANGUAGES,
  PROCESSING_STATUSES,
  SUGGESTED_EVENT_TYPES,
  type DocumentCategory,
  type DocumentFileType,
  type DocumentLanguage,
  type ProcessingStatus,
  type SuggestedEventType,
} from '../documents.types.js';

/** A date found by the AI (see ExtractedDate). Stored as text: a calendar day, no time zone. */
@Schema({ _id: false })
export class ExtractedDateEntry {
  // YYYY-MM-DD
  @Prop({ required: true })
  date: string;

  // HH:mm, only when the document gives a time
  @Prop()
  time?: string;

  @Prop({ required: true })
  label: string;

  @Prop({ required: true, enum: SUGGESTED_EVENT_TYPES, type: String })
  suggestedEventType: SuggestedEventType;
}
const ExtractedDateEntrySchema = SchemaFactory.createForClass(ExtractedDateEntry);

@Schema({ _id: false })
export class FrenchSummaryEntry {
  @Prop({ required: true })
  summary: string;

  @Prop({ type: [String], default: [] })
  keyPoints: string[];
}
const FrenchSummaryEntrySchema = SchemaFactory.createForClass(FrenchSummaryEntry);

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

  // --- AI analysis (pipeline 1), filled when READY. Day 5 documents get them on their first run.

  @Prop({ enum: DOCUMENT_LANGUAGES, type: String })
  language?: DocumentLanguage;

  // What the AI chose, kept even when the user had set `category` (which then stays theirs).
  @Prop({ enum: DOCUMENT_CATEGORIES, type: String })
  aiCategory?: DocumentCategory;

  // 0–1
  @Prop()
  categoryConfidence?: number;

  // In the document's language.
  @Prop()
  summary?: string;

  @Prop({ type: [String], default: [] })
  keyPoints: string[];

  // The two fields above in French, kept after the first request (a READY analysis never changes).
  @Prop({ type: FrenchSummaryEntrySchema })
  frenchSummary?: FrenchSummaryEntry;

  @Prop({ type: [ExtractedDateEntrySchema], default: [] })
  extractedDates: ExtractedDateEntry[];

  // True when the text was too long and the AI read only its start and end.
  @Prop()
  analysisTruncated?: boolean;

  @Prop()
  analyzedAt?: Date;

  // --- Worker bookkeeping (the document's status is the queue, see DocumentAnalysisWorker).

  // When the current run claimed the document; a run older than 10 minutes is considered stuck.
  @Prop()
  processingStartedAt?: Date;

  // Random id of the run that claimed the document: only that run may write its result.
  @Prop()
  processingRunId?: string;

  // Runs started since the last upload or "Relancer l'analyse"; 3 stuck runs → FAILED.
  @Prop({ required: true, default: 0 })
  processingAttempts: number;

  // --- Semantic search index (Day 7): the text's chunks + embeddings in `documentchunks`.
  // Every document with text gets them once its analysis is over (READY or FAILED); separate
  // fields from the analysis, so the two never overwrite each other.

  // Set when every chunk is written.
  @Prop()
  indexedAt?: Date;

  // The model that made the vectors (AiService.embeddingId, e.g. "jina-embeddings-v3@1024"), set
  // with indexedAt. The document is searchable only when it is the current model; any other value
  // (or none) puts it in the indexing queue.
  @Prop()
  indexModel?: string;

  @Prop()
  chunkCount?: number;

  // More than MAX_CHUNKS chunks: the end of the text isn't searchable.
  @Prop()
  indexTruncated?: boolean;

  // Claim of the current indexing run (same pattern as processingRunId / processingStartedAt).
  @Prop()
  indexRunId?: string;

  @Prop()
  indexStartedAt?: Date;

  // Not tried again before this time (after an AI service error: provider down, quota).
  @Prop()
  indexRetryAt?: Date;

  // Runs that crashed or got unusable vectors since the last success; API errors don't count.
  // 3 → not tried again.
  @Prop({ required: true, default: 0 })
  indexAttempts: number;

  createdAt: Date;
  updatedAt: Date;
}

export type LegalDocumentDocument = HydratedDocument<LegalDocument>;
export const LegalDocumentSchema = SchemaFactory.createForClass(LegalDocument);

// A case's documents, the newest everywhere (dashboard), and the tag filter.
LegalDocumentSchema.index({ case: 1, createdAt: -1 });
LegalDocumentSchema.index({ createdAt: -1 });
// Documents analysed over a period (dashboard).
LegalDocumentSchema.index({ case: 1, analyzedAt: -1 });
LegalDocumentSchema.index({ tags: 1 });
// The AI worker: the oldest UPLOADED document, and stuck PROCESSING ones.
LegalDocumentSchema.index({ processingStatus: 1, createdAt: 1 });
// The indexing queue: the oldest documents not indexed with the current model.
LegalDocumentSchema.index({ indexModel: 1, createdAt: 1 });
