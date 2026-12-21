/**
 * Creates the Atlas Vector Search index on `documentchunks` and waits until it can be queried.
 * Safe to run twice: an existing index with the same definition is left alone.
 * Run once per database (mizan-dev, then mizan before the Day 7 deploy).
 *
 * Run from backend/ (uses MONGODB_URI and EMBEDDING_DIMENSIONS from .env):
 *   npx tsx scripts/create-vector-index.ts
 * Production: set the prod MONGODB_URI in the shell for this command only (it overrides .env).
 */
import mongoose from 'mongoose';
import { validate } from '../src/config/env.validation.js';
import {
  CHUNK_COLLECTION,
  VECTOR_INDEX_NAME,
  vectorIndexDefinition,
} from '../src/modules/ai/vector-index.js';

const WAIT_MS = 5 * 60_000;
const POLL_MS = 5_000;

process.loadEnvFile('.env');
const env = validate(process.env);
const definition = vectorIndexDefinition(env.EMBEDDING_DIMENSIONS);

type SearchIndexInfo = {
  name?: string;
  status?: string;
  queryable?: boolean;
  latestDefinition?: { fields?: { type?: string; path?: string; numDimensions?: number }[] };
};

await mongoose.connect(env.MONGODB_URI);
try {
  const db = mongoose.connection.db;
  if (!db) throw new Error('No database handle after connecting');
  console.log(`Database: ${db.databaseName} · collection: ${CHUNK_COLLECTION}`);

  // Atlas refuses to create a search index on a collection that doesn't exist yet.
  const exists = await db.listCollections({ name: CHUNK_COLLECTION }).hasNext();
  if (!exists) {
    await db.createCollection(CHUNK_COLLECTION);
    console.log('Collection created');
  }
  const collection = db.collection(CHUNK_COLLECTION);

  const find = async (): Promise<SearchIndexInfo | undefined> =>
    (await collection.listSearchIndexes(VECTOR_INDEX_NAME).toArray())[0] as
      | SearchIndexInfo
      | undefined;

  const existing = await find();
  if (existing) {
    const vector = existing.latestDefinition?.fields?.find((field) => field.type === 'vector');
    const filters = (existing.latestDefinition?.fields ?? [])
      .filter((field) => field.type === 'filter')
      .map((field) => field.path)
      .sort();
    const sameDimensions = vector?.numDimensions === env.EMBEDDING_DIMENSIONS;
    const sameFilters = filters.join(',') === 'case,document';
    if (!sameDimensions || !sameFilters) {
      console.error(
        `Index "${VECTOR_INDEX_NAME}" exists with a different definition ` +
          `(dimensions ${vector?.numDimensions ?? '?'}, filters ${filters.join(', ') || 'none'}). ` +
          'Delete it in Atlas (Search & Vector Search), then run this script again. ' +
          'Changing the dimensions also means re-embedding every document.',
      );
      process.exitCode = 1;
    } else {
      console.log(`Index "${VECTOR_INDEX_NAME}" already exists (status ${existing.status ?? '?'})`);
    }
  } else {
    await collection.createSearchIndex({ name: VECTOR_INDEX_NAME, type: 'vectorSearch', definition });
    console.log(`Index "${VECTOR_INDEX_NAME}" requested (${env.EMBEDDING_DIMENSIONS} dimensions)`);
  }

  if (process.exitCode !== 1) {
    // A new index takes a moment to build; until it's queryable, searches return nothing.
    const deadline = Date.now() + WAIT_MS;
    let index = await find();
    while (!index?.queryable && Date.now() < deadline) {
      console.log(`  waiting… status ${index?.status ?? 'unknown'}`);
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      index = await find();
    }
    if (index?.queryable) {
      console.log(`Index ready: status ${index.status ?? '?'}, queryable`);
    } else {
      console.error('Index not queryable after 5 minutes: check it in Atlas (Search & Vector Search)');
      process.exitCode = 1;
    }
  }
} finally {
  await mongoose.disconnect();
}
