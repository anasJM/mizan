import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type BeforeApplicationShutdown } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { LegalDocument } from '../documents/schemas/legal-document.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { NotificationType } from '../notifications/notifications.types.js';
import { AiError, AiService, type AiErrorReason } from './ai.service.js';
import { analyzeDocument } from './chains/document-analysis.chain.js';
import { DocumentChunksService } from './document-chunks.service.js';
import { MAX_INDEX_ATTEMPTS, splitIntoChunks } from './document-chunks.js';

/**
 * A PROCESSING run older than this is considered stuck (Render restarted, the process crashed).
 * Must stay above the longest live run: 4 × AiService's 60-s timeout (2 models, 1 retry each).
 */
const STUCK_AFTER_MS = 10 * 60_000;
/** After this many stuck runs the document is FAILED instead of being tried again. */
const MAX_ATTEMPTS = 3;
/** Safety net: stuck runs are swept and missed documents picked up at least this often. */
const TICK_MS = 60_000;

const ERROR_MESSAGES: Record<AiErrorReason, string> = {
  RATE_LIMIT: 'Le service d’IA est saturé. Relancez l’analyse dans quelques minutes.',
  TIMEOUT: 'L’analyse IA a échoué. Relancez-la dans un instant.',
  INVALID_OUTPUT: 'L’analyse IA a échoué. Relancez-la dans un instant.',
  UNAVAILABLE: 'L’analyse IA a échoué. Relancez-la dans un instant.',
};
const STUCK_MESSAGE = 'L’analyse n’a pas pu aboutir. Relancez-la dans un instant.';

/** After an AI service error (provider down, quota), a document waits this long before indexing again. */
const INDEX_RETRY_MS = 10 * 60_000;

type IndexOutcome = 'indexed' | 'none' | 'paused';

/**
 * Pipeline 1 in the background: classify + summarize every UPLOADED document, then (Day 7) split
 * every analysed document with text into chunks and embed them for semantic search.
 *
 * Analysis comes first: after each indexed document the worker looks for new uploads again.
 * Indexing pauses until the next tick after any failure, so an outage of the embedding API costs
 * about one call a minute, not one per document.
 *
 * The documents' `processingStatus` IS the queue: nothing is kept in memory, so a restart loses
 * nothing. One document at a time (free-tier rate limits). Each run claims a document with an
 * atomic update and a random run id; every later write is conditional on that run id, so a
 * document deleted mid-run, or taken over by another instance during a deploy, is never
 * overwritten.
 *
 * Started by main.ts only (not by a lifecycle hook), so `npm run seed`, which boots the same
 * modules, never analyses anything.
 */
@Injectable()
export class DocumentAnalysisWorker implements BeforeApplicationShutdown {
  private readonly logger = new Logger(DocumentAnalysisWorker.name);
  private timer?: NodeJS.Timeout;
  private started = false;
  private stopping = false;
  /** A drain loop is running in this instance. */
  private running = false;
  /** kick() arrived while the loop was running: look for work once more before stopping. */
  private wakeAgain = false;
  /** The document this instance is analysing, to give it back on shutdown. */
  private current?: { id: Types.ObjectId; runId: string };
  /** The document this instance is indexing, to give it back on shutdown. */
  private currentIndex?: { id: Types.ObjectId; runId: string };

  constructor(
    @InjectModel(LegalDocument.name) private readonly documentModel: Model<LegalDocument>,
    private readonly ai: AiService,
    private readonly chunks: DocumentChunksService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Called once by main.ts after the server listens: picks up whatever was left UPLOADED. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log('AI worker started');
    void this.removeOrphanChunks();
    void this.tick();
  }

  /**
   * Once at startup: chunks whose document no longer exists. Left when the process died while
   * writing the chunks of a document deleted at that moment. They never show in a search, but a
   * deleted document's text must not stay in the database.
   */
  private async removeOrphanChunks(): Promise<void> {
    try {
      // Chunks first, documents second: a document always exists before its chunks, so one
      // uploaded and indexed in between can't look like an orphan.
      const withChunks = await this.chunks.documentIds();
      const existing = await this.documentModel.find({ _id: { $in: withChunks } }).select('_id').lean();
      const known = new Set(existing.map((doc) => doc._id.toString()));
      for (const id of withChunks) {
        if (known.has(id.toString())) continue;
        const removed = await this.chunks.removeForDocument(id);
        this.logger.warn(`Document ${id.toString()} no longer exists: ${removed} leftover chunks removed`);
      }
    } catch (error) {
      this.logger.error('Cleanup of leftover chunks failed', error instanceof Error ? error.stack : undefined);
    }
  }

  /** New work (an upload, "Relancer l'analyse"): start now instead of at the next tick. */
  kick(): void {
    if (!this.started || this.stopping) return;
    void this.drain();
  }

  /**
   * NestJS lifecycle hook: called on SIGTERM (Render deploy or restart), BEFORE Mongoose closes
   * its connection. The document being analysed goes back to UPLOADED so the next instance takes
   * it at once, and this attempt doesn't count.
   */
  async beforeApplicationShutdown(): Promise<void> {
    this.stopping = true;
    clearInterval(this.timer);
    await this.releaseIndexRun();
    const current = this.current;
    if (!current) return;
    try {
      await this.documentModel.updateOne(
        { _id: current.id, processingRunId: current.runId, processingStatus: 'PROCESSING' },
        { $set: { processingStatus: 'UPLOADED' }, $inc: { processingAttempts: -1 } },
      );
      this.logger.log(`Document ${current.id.toString()}: analysis interrupted, back in the queue`);
    } catch (error) {
      this.logger.warn(`Could not requeue document ${current.id.toString()}: ${errorName(error)}`);
    }
  }

  /** Shutdown during indexing: the claim is dropped so the next instance indexes it at once. */
  private async releaseIndexRun(): Promise<void> {
    const current = this.currentIndex;
    if (!current) return;
    try {
      await this.documentModel.updateOne(
        { _id: current.id, indexRunId: current.runId },
        { $unset: { indexRunId: 1, indexStartedAt: 1 }, $inc: { indexAttempts: -1 } },
      );
      this.logger.log(`Document ${current.id.toString()}: indexing interrupted, back in the queue`);
    } catch (error) {
      this.logger.warn(`Could not requeue indexing of ${current.id.toString()}: ${errorName(error)}`);
    }
  }

  private async tick(): Promise<void> {
    try {
      await this.sweepStuckRuns();
    } catch (error) {
      this.logger.error('Sweep of stuck analyses failed', error instanceof Error ? error.stack : undefined);
    }
    await this.drain();
  }

  /**
   * Analyses UPLOADED documents one by one, then indexes analysed ones, until there is nothing
   * left (or indexing paused after a failure).
   */
  private async drain(): Promise<void> {
    if (this.running) {
      this.wakeAgain = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.wakeAgain = false;
        while (!this.stopping) {
          if (await this.processNext()) continue; // analysis first
          if ((await this.indexNext()) !== 'indexed') break;
        }
      } while (this.wakeAgain && !this.stopping);
    } catch (error) {
      // A database error: stop here, the next tick tries again.
      this.logger.error('AI worker loop failed', error instanceof Error ? error.stack : undefined);
    } finally {
      this.running = false;
    }
  }

  /** Claims and analyses the oldest UPLOADED document. False when there is none. */
  private async processNext(): Promise<boolean> {
    const runId = randomUUID();
    const doc = await this.documentModel
      .findOneAndUpdate(
        { processingStatus: 'UPLOADED' },
        {
          $set: { processingStatus: 'PROCESSING', processingRunId: runId, processingStartedAt: new Date() },
          $inc: { processingAttempts: 1 },
        },
        { sort: { createdAt: 1 }, returnDocument: 'after' },
      )
      .select('+extractedText');
    if (!doc) return false;

    const id = doc._id;
    // Writes only land if this run still owns the document and it is still PROCESSING
    // (not deleted, not swept as stuck, not given back on shutdown, not re-claimed).
    const owned = { _id: id, processingRunId: runId, processingStatus: 'PROCESSING' as const };
    this.current = { id, runId };
    const started = Date.now();
    try {
      const { analysis, truncated } = await analyzeDocument(this.ai, doc.title, doc.extractedText);
      // The category first, while the run still owns the document, and only if nobody set one:
      // a category chosen by the user, even during the run, always wins.
      await this.documentModel.updateOne(
        { ...owned, category: null },
        { $set: { category: analysis.category } },
      );
      const saved = await this.documentModel.updateOne(owned, {
        $set: {
          processingStatus: 'READY',
          language: analysis.language,
          aiCategory: analysis.category,
          categoryConfidence: analysis.categoryConfidence,
          summary: analysis.summary,
          keyPoints: analysis.keyPoints,
          extractedDates: analysis.extractedDates,
          analysisTruncated: truncated,
          analyzedAt: new Date(),
        },
        $unset: { processingError: 1 },
      });
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      this.logger.log(
        saved.matchedCount === 1
          ? `Document ${id.toString()}: analysed in ${seconds} s`
          : `Document ${id.toString()}: result dropped (deleted or taken over meanwhile)`,
      );
      if (saved.matchedCount === 1) await this.notifyUploader(id, runId, 'DOCUMENT_READY');
    } catch (error) {
      if (this.stopping) return false; // shutdown: beforeApplicationShutdown gave it back
      const reason = error instanceof AiError ? error.reason : 'UNAVAILABLE';
      // Logs carry the id and the reason only, never the document's text or title.
      if (error instanceof AiError) {
        this.logger.warn(`Document ${id.toString()}: analysis failed, ${error.message}`);
      } else {
        this.logger.error(
          `Document ${id.toString()}: analysis failed`,
          error instanceof Error ? error.stack : undefined,
        );
      }
      const saved = await this.documentModel.updateOne(owned, {
        $set: { processingStatus: 'FAILED', processingError: ERROR_MESSAGES[reason] },
      });
      if (saved.matchedCount === 1) await this.notifyUploader(id, runId, 'DOCUMENT_FAILED');
    } finally {
      this.current = undefined;
    }
    return true;
  }

  /**
   * Claims the oldest document waiting for the search index, splits its text, embeds the chunks
   * and stores them. 'none' when nothing is waiting, 'paused' after a failure.
   */
  private async indexNext(): Promise<IndexOutcome> {
    const runId = randomUUID();
    const now = new Date();
    const doc = await this.documentModel
      .findOneAndUpdate(
        {
          // Analysis over (FAILED ones too: searchable even when the LLM is down), with text.
          processingStatus: { $in: ['READY', 'FAILED'] },
          textLength: { $gt: 0 },
          // Never indexed, or indexed with another model (after a switch of provider).
          indexModel: { $ne: this.ai.embeddingId },
          // `$not` forms also match documents from before Day 7, which have none of these fields.
          indexAttempts: { $not: { $gte: MAX_INDEX_ATTEMPTS } },
          indexRetryAt: { $not: { $gt: now } },
          // Not being indexed right now (a claim older than 10 minutes is a dead run).
          indexStartedAt: { $not: { $gte: new Date(now.getTime() - STUCK_AFTER_MS) } },
        },
        {
          $set: { indexRunId: runId, indexStartedAt: now },
          $inc: { indexAttempts: 1 },
        },
        { sort: { createdAt: 1 }, returnDocument: 'after' },
      )
      .select('+extractedText');
    if (!doc) return 'none';

    const id = doc._id;
    const owned = { _id: id, indexRunId: runId };
    this.currentIndex = { id, runId };
    const started = Date.now();
    try {
      const { chunks, truncated } = await splitIntoChunks(doc.extractedText);
      const vectors = await this.ai.embedPassages(chunks);
      await this.chunks.replace(id, doc.case, chunks, vectors);
      const saved = await this.documentModel.updateOne(owned, {
        $set: {
          indexedAt: new Date(),
          indexModel: this.ai.embeddingId,
          chunkCount: chunks.length,
          indexTruncated: truncated,
          indexAttempts: 0, // only failures since the last success count
        },
        $unset: { indexRunId: 1, indexStartedAt: 1, indexRetryAt: 1 },
      });
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      if (saved.matchedCount === 1) {
        this.logger.log(`Document ${id.toString()}: indexed, ${chunks.length} chunks in ${seconds} s`);
      } else if (!(await this.documentModel.exists({ _id: id }))) {
        // Deleted during the run: DocumentsService.remove may have deleted the chunks before we
        // wrote them, so remove them here too.
        await this.chunks.removeForDocument(id);
        this.logger.log(`Document ${id.toString()}: deleted during indexing, chunks removed`);
      } else {
        // Another run took it over (a dead-run claim after 10 min): same chunks, nothing to undo.
        this.logger.log(`Document ${id.toString()}: indexing taken over by another run`);
      }
      return 'indexed';
    } catch (error) {
      if (this.stopping) return 'paused'; // shutdown: releaseIndexRun gave it back
      // The AI service failed (down, quota, timeout): wait and try again, without counting it.
      // Unusable vectors or a database error count: 3 of them and the document isn't tried again.
      const serviceError = error instanceof AiError && error.reason !== 'INVALID_OUTPUT';
      if (error instanceof AiError) {
        this.logger.warn(`Document ${id.toString()}: indexing failed, ${error.message}, retry in 10 min`);
      } else {
        this.logger.error(
          `Document ${id.toString()}: indexing failed`,
          error instanceof Error ? error.stack : undefined,
        );
      }
      await this.documentModel.updateOne(owned, {
        $set: { indexRetryAt: new Date(Date.now() + INDEX_RETRY_MS) },
        $unset: { indexRunId: 1, indexStartedAt: 1 },
        ...(serviceError && { $inc: { indexAttempts: -1 } }),
      });
      return 'paused';
    } finally {
      this.currentIndex = undefined;
    }
  }

  /**
   * Tells the person who uploaded the document (only them: 8 uploads would be 8 notifications for
   * everyone). A new run replaces the last one's notification. The document is read again: it may
   * have been renamed or deleted during the run.
   */
  private async notifyUploader(
    id: Types.ObjectId,
    runId: string,
    type: NotificationType,
  ): Promise<void> {
    try {
      const doc = await this.documentModel.findById(id).select('title case uploadedBy').lean();
      if (!doc) return;
      const entityId = id.toString();
      await this.notifications.removeFor(entityId);
      await this.notifications.notify([
        {
          userId: doc.uploadedBy.toString(),
          type,
          key: `document:${entityId}:${runId}`,
          entityId,
          caseId: doc.case.toString(),
          details: { title: doc.title },
        },
      ]);
    } catch (error) {
      // The analysis is saved: a missing notification must not make it look failed.
      this.logger.warn(`Document ${id.toString()}: uploader not notified, ${errorName(error)}`);
    }
  }

  /** PROCESSING for more than 10 minutes = the run died. Try again, or FAILED after 3 runs. */
  private async sweepStuckRuns(): Promise<void> {
    const stuck = {
      processingStatus: 'PROCESSING' as const,
      // Also matches a document with no start date.
      processingStartedAt: { $not: { $gte: new Date(Date.now() - STUCK_AFTER_MS) } },
    };
    // One by one, not updateMany: each uploader has to be told.
    let failedCount = 0;
    for (;;) {
      const failed = await this.documentModel.findOneAndUpdate(
        { ...stuck, processingAttempts: { $gte: MAX_ATTEMPTS } },
        { $set: { processingStatus: 'FAILED', processingError: STUCK_MESSAGE } },
      );
      if (!failed) break;
      failedCount += 1;
      await this.notifyUploader(failed._id, failed.processingRunId ?? 'stuck', 'DOCUMENT_FAILED');
    }
    const requeued = await this.documentModel.updateMany(stuck, {
      $set: { processingStatus: 'UPLOADED' },
    });
    if (failedCount > 0 || requeued.modifiedCount > 0) {
      this.logger.warn(
        `Stuck analyses: ${requeued.modifiedCount} back in the queue, ${failedCount} failed`,
      );
    }
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error';
}
