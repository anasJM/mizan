import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import type { Env } from '../../config/env.validation.js';
import { DocumentChunk } from './schemas/document-chunk.schema.js';
import { VECTOR_INDEX_NAME } from './vector-index.js';

/** A chunk found by the vector search. `score`: Atlas's (1 + cosine) / 2, from 0 to 1. */
export type ChunkHit = {
  document: Types.ObjectId;
  chunkIndex: number;
  text: string;
  score: number;
};

/** Atlas adds new chunks to the vector index a few seconds after they are written. */
const SEARCHABLE_POLL_MS = 1_000;
const SEARCHABLE_TIMEOUT_MS = 45_000;
/** Other documents of the case with exactly the same text can come before this one. */
const SEARCHABLE_CANDIDATES = 20;
/** (1 + cosine) / 2 of a vector with itself is 1; a passage indexed with another model isn't close. */
const SAME_VECTOR_SCORE = 0.999;

/** Candidates the index compares per result (Atlas recommends 10–20× the limit). */
const CANDIDATES_PER_RESULT = 10;

/**
 * The `documentchunks` collection: a document's text in pieces, with their embeddings.
 * Written by DocumentAnalysisWorker, removed with the document (DocumentsService.remove).
 */
@Injectable()
export class DocumentChunksService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DocumentChunksService.name);

  constructor(
    @InjectModel(DocumentChunk.name) private readonly chunkModel: Model<DocumentChunk>,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * NestJS lifecycle hook, once at startup. $vectorSearch on a missing (or still building) index
   * returns no results and NO error, so the search would look empty for no visible reason: say it
   * in the log. Never throws; read-only (`npm run seed` runs it too).
   */
  async onApplicationBootstrap(): Promise<void> {
    try {
      const indexes = (await this.chunkModel.listSearchIndexes()) as {
        name?: string;
        queryable?: boolean;
        status?: string;
        latestDefinition?: { fields?: { type?: string; numDimensions?: number }[] };
      }[];
      const index = indexes.find((found) => found.name === VECTOR_INDEX_NAME);
      const expected = this.config.get('EMBEDDING_DIMENSIONS', { infer: true });
      const dimensions = index?.latestDefinition?.fields?.find((f) => f.type === 'vector')?.numDimensions;
      if (!index) {
        this.logger.warn(
          `Vector index "${VECTOR_INDEX_NAME}" missing: semantic search returns nothing. ` +
            'Run: npx tsx scripts/create-vector-index.ts',
        );
      } else if (dimensions !== expected) {
        this.logger.warn(
          `Vector index has ${dimensions ?? '?'} dimensions, EMBEDDING_DIMENSIONS is ${expected}: ` +
            'semantic search will fail. See scripts/create-vector-index.ts',
        );
      } else if (!index.queryable) {
        this.logger.warn(`Vector index not queryable yet (status ${index.status ?? '?'})`);
      }
    } catch (error) {
      this.logger.warn(
        `Could not check the vector index: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }

  /**
   * The chunks closest to `queryVector`, best first, among the given cases only: the filter runs
   * inside $vectorSearch (before the top results are chosen), so another case's chunks can
   * neither show nor push the user's own results out of the list.
   */
  async search(queryVector: number[], caseIds: Types.ObjectId[], limit: number): Promise<ChunkHit[]> {
    if (caseIds.length === 0) return [];
    return this.chunkModel.aggregate<ChunkHit>([
      {
        $vectorSearch: {
          index: VECTOR_INDEX_NAME,
          path: 'embedding',
          queryVector,
          numCandidates: limit * CANDIDATES_PER_RESULT,
          limit,
          filter: { case: { $in: caseIds } },
        },
      },
      {
        $project: {
          _id: 0,
          document: 1,
          chunkIndex: 1,
          text: 1,
          score: { $meta: 'vectorSearchScore' },
        },
      },
    ]);
  }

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

  /**
   * Waits until the vector search finds the chunks written by `replace`. Until then the search and
   * the assistant would say that the document has no answer. Looks for the last chunk with its own
   * vector: the index follows the order of the writes, so the others are there too. False when it
   * isn't there after 45 s, or when `stopped` says to leave.
   */
  async waitUntilSearchable(
    documentId: Types.ObjectId,
    caseId: Types.ObjectId,
    vectors: number[][],
    stopped: () => boolean,
  ): Promise<boolean> {
    const last = vectors.length - 1;
    if (last < 0) return true;
    const deadline = Date.now() + SEARCHABLE_TIMEOUT_MS;
    while (!stopped()) {
      const hits = await this.search(vectors[last], [caseId], SEARCHABLE_CANDIDATES);
      const found = hits.some(
        (hit) =>
          hit.document.equals(documentId) && hit.chunkIndex === last && hit.score >= SAME_VECTOR_SCORE,
      );
      if (found) return true;
      if (Date.now() >= deadline) return false;
      await new Promise((resolve) => setTimeout(resolve, SEARCHABLE_POLL_MS));
    }
    return false;
  }

  /**
   * The text of given passages, by "documentId#chunkIndex" (the sources of the assistant's old
   * answers). No access check here: the caller must have checked the documents.
   */
  async findTexts(
    passages: { document: Types.ObjectId; chunkIndex: number }[],
  ): Promise<Map<string, string>> {
    if (passages.length === 0) return new Map();
    const found = await this.chunkModel
      .find({
        document: { $in: passages.map((passage) => passage.document) },
        chunkIndex: { $in: passages.map((passage) => passage.chunkIndex) },
      })
      .select('document chunkIndex text')
      .lean();
    return new Map(found.map((chunk) => [`${chunk.document.toString()}#${chunk.chunkIndex}`, chunk.text]));
  }

  /**
   * The texts of a document's passages 0 to `lastIndex`, in order; empty when that one doesn't exist.
   * No access check here either.
   */
  async textsUpTo(document: Types.ObjectId, lastIndex: number): Promise<string[]> {
    const found = await this.chunkModel
      .find({ document, chunkIndex: { $lte: lastIndex } })
      .sort({ chunkIndex: 1 })
      .select('chunkIndex text')
      .lean();
    return found.at(-1)?.chunkIndex === lastIndex ? found.map((chunk) => chunk.text) : [];
  }

  /** The documents that have chunks (some may not exist any more). */
  documentIds(): Promise<Types.ObjectId[]> {
    return this.chunkModel.distinct('document');
  }

  /** Every chunk of a document. Returns how many were removed. */
  async removeForDocument(documentId: Types.ObjectId | string): Promise<number> {
    const { deletedCount } = await this.chunkModel.deleteMany({ document: documentId });
    return deletedCount;
  }
}
