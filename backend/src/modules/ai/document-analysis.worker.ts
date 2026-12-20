import { randomUUID } from 'node:crypto';
import { Injectable, Logger, type BeforeApplicationShutdown } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { LegalDocument } from '../documents/schemas/legal-document.schema.js';
import { AiError, AiService, type AiErrorReason } from './ai.service.js';
import { analyzeDocument } from './chains/document-analysis.chain.js';

/**
 * A PROCESSING run older than this is considered stuck (Render restarted, the process crashed).
 * Must stay above the longest live run: 2 × AiService's 150-s timeout.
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

/**
 * Pipeline 1 in the background: classify + summarize every UPLOADED document.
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

  constructor(
    @InjectModel(LegalDocument.name) private readonly documentModel: Model<LegalDocument>,
    private readonly ai: AiService,
  ) {}

  /** Called once by main.ts after the server listens: picks up whatever was left UPLOADED. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.logger.log('AI worker started');
    void this.tick();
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

  private async tick(): Promise<void> {
    try {
      await this.sweepStuckRuns();
    } catch (error) {
      this.logger.error('Sweep of stuck analyses failed', error instanceof Error ? error.stack : undefined);
    }
    await this.drain();
  }

  /** Analyses UPLOADED documents one by one until there are none left. */
  private async drain(): Promise<void> {
    if (this.running) {
      this.wakeAgain = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.wakeAgain = false;
        while (!this.stopping && (await this.processNext())) {
          // next document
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
      await this.documentModel.updateOne(owned, {
        $set: { processingStatus: 'FAILED', processingError: ERROR_MESSAGES[reason] },
      });
    } finally {
      this.current = undefined;
    }
    return true;
  }

  /** PROCESSING for more than 10 minutes = the run died. Try again, or FAILED after 3 runs. */
  private async sweepStuckRuns(): Promise<void> {
    const stuck = {
      processingStatus: 'PROCESSING' as const,
      // Also matches a document with no start date.
      processingStartedAt: { $not: { $gte: new Date(Date.now() - STUCK_AFTER_MS) } },
    };
    const failed = await this.documentModel.updateMany(
      { ...stuck, processingAttempts: { $gte: MAX_ATTEMPTS } },
      { $set: { processingStatus: 'FAILED', processingError: STUCK_MESSAGE } },
    );
    const requeued = await this.documentModel.updateMany(stuck, {
      $set: { processingStatus: 'UPLOADED' },
    });
    if (failed.modifiedCount > 0 || requeued.modifiedCount > 0) {
      this.logger.warn(
        `Stuck analyses: ${requeued.modifiedCount} back in the queue, ${failed.modifiedCount} failed`,
      );
    }
  }
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error';
}
