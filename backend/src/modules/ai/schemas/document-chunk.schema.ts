import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Schema as MongooseSchema, type HydratedDocument, type Types } from 'mongoose';
import { Case } from '../../cases/schemas/case.schema.js';
import { LegalDocument } from '../../documents/schemas/legal-document.schema.js';
import { CHUNK_COLLECTION } from '../vector-index.js';

/**
 * A piece of a document's text with its embedding, for semantic search (Atlas Vector Search
 * index `chunk_vector_index`, see vector-index.ts).
 *
 * `case` and `document` are ObjectIds and filter fields of the index: a search is limited to the
 * user's accessible cases inside $vectorSearch. No title is stored: results look up the live
 * document, so a renamed title is never stale and chunks of a deleted document never show.
 *
 * One chunk per (document, chunkIndex): indexing upserts on that pair, so a run done twice
 * (a crash, two instances during a deploy) overwrites the same chunks instead of duplicating them.
 */
@Schema({ collection: CHUNK_COLLECTION, timestamps: true })
export class DocumentChunk {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: LegalDocument.name, required: true })
  document: Types.ObjectId;

  // Copied from the document (a document never changes case).
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Case.name, required: true })
  case: Types.ObjectId;

  // Position in the document, from 0.
  @Prop({ required: true, min: 0 })
  chunkIndex: number;

  @Prop({ required: true })
  text: string;

  // EMBEDDING_DIMENSIONS numbers (passage mode). Never needed outside the vector search.
  @Prop({ type: [Number], required: true, select: false })
  embedding: number[];
}

export type DocumentChunkDocument = HydratedDocument<DocumentChunk>;
export const DocumentChunkSchema = SchemaFactory.createForClass(DocumentChunk);

// Upsert key, and deleting a document's chunks.
DocumentChunkSchema.index({ document: 1, chunkIndex: 1 }, { unique: true });
