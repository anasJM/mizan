/**
 * Read-only: where each document stands in the semantic-search indexing queue, and the number
 * of chunks (incl. orphans, chunks whose document no longer exists: should always be 0).
 *
 * Run from backend/ (database from MONGODB_URI in .env):
 *   npx tsx scripts/index-status.ts
 */
import mongoose from 'mongoose';
import { validate } from '../src/config/env.validation.js';
import { CHUNK_COLLECTION } from '../src/modules/ai/vector-index.js';

process.loadEnvFile('.env');
const env = validate(process.env);
// Same value as AiService.embeddingId.
const embeddingId = `${env.EMBEDDING_MODEL}@${env.EMBEDDING_DIMENSIONS}`;

type Row = {
  _id: mongoose.Types.ObjectId;
  processingStatus: string;
  textLength?: number;
  indexedAt?: Date;
  indexModel?: string;
  chunkCount?: number;
  indexAttempts?: number;
  indexRetryAt?: Date;
  indexStartedAt?: Date;
};

await mongoose.connect(env.MONGODB_URI);
try {
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database handle after connecting');
  const now = Date.now();
  const rows = await db
    .collection<Row>('documents')
    .find({}, { projection: { extractedText: 0, summary: 0, keyPoints: 0, extractedDates: 0 } })
    .sort({ createdAt: 1 })
    .toArray();
  const perDocument = await db
    .collection(CHUNK_COLLECTION)
    .aggregate<{ _id: mongoose.Types.ObjectId; n: number }>([
      { $group: { _id: '$document', n: { $sum: 1 } } },
    ])
    .toArray();
  const chunksOf = new Map(perDocument.map((group) => [group._id.toString(), group.n]));
  const ids = new Set(rows.map((row) => row._id.toString()));

  console.log(`Database: ${db.databaseName} · model: ${embeddingId}`);
  for (const row of rows) {
    const analysed = row.processingStatus === 'READY' || row.processingStatus === 'FAILED';
    const state = row.indexModel === embeddingId
      ? `indexed (${row.chunkCount ?? 0})`
      : !row.textLength
        ? 'no text'
        : analysed
          ? row.indexModel
            ? 'other model'
            : 'waiting'
          : 'analysis first';
    const retry = row.indexRetryAt && +row.indexRetryAt > now
      ? ` · retry in ${Math.ceil((+row.indexRetryAt - now) / 60_000)} min`
      : '';
    console.log(
      `${row._id.toString()}  ${row.processingStatus.padEnd(10)} ${state.padEnd(15)} ` +
        `chunks ${chunksOf.get(row._id.toString()) ?? 0} · attempts ${row.indexAttempts ?? 0}${retry}` +
        `${row.indexStartedAt ? ' · running' : ''}`,
    );
  }
  const orphans = perDocument
    .filter((group) => !ids.has(group._id.toString()))
    .reduce((sum, group) => sum + group.n, 0);
  const total = perDocument.reduce((sum, group) => sum + group.n, 0);
  console.log(`${rows.length} documents · ${total} chunks · ${orphans} orphan chunks`);
} finally {
  await mongoose.disconnect();
}
