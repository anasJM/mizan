import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { DocumentChunk } from './schemas/document-chunk.schema.js';

/**
 * The `documentchunks` collection: a document's text in pieces, with their embeddings.
 * Written by DocumentAnalysisWorker, removed with the document (DocumentsService.remove).
 */
@Injectable()
export class DocumentChunksService {
  constructor(@InjectModel(DocumentChunk.name) private readonly chunkModel: Model<DocumentChunk>) {}

  /**
   * Stores a document's chunks, replacing what an earlier run left. Upserts on
   * (document, chunkIndex), so a run done twice writes the same chunks again instead of
   * duplicating them; chunks past the new count (a shorter earlier version) are removed.
   */
  async replace(
    documentId: Types.ObjectId,
    caseId: Types.ObjectId,
    chunks: string[],
    vectors: number[][],
  ): Promise<void> {
    if (chunks.length !== vectors.length) {
      throw new Error(`${vectors.length} vectors for ${chunks.length} chunks`);
    }
    if (chunks.length > 0) {
      await this.chunkModel.bulkWrite(
        chunks.map((text, chunkIndex) => ({
          updateOne: {
            filter: { document: documentId, chunkIndex },
            update: { $set: { case: caseId, text, embedding: vectors[chunkIndex] } },
            upsert: true,
          },
        })),
        { ordered: false },
      );
    }
    await this.chunkModel.deleteMany({ document: documentId, chunkIndex: { $gte: chunks.length } });
  }

  /** Every chunk of a document. Returns how many were removed. */
  async removeForDocument(documentId: Types.ObjectId | string): Promise<number> {
    const { deletedCount } = await this.chunkModel.deleteMany({ document: documentId });
    return deletedCount;
  }
}
