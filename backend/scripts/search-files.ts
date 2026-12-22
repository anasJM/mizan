/**
 * Semantic search on local files, without the database: same text extraction, chunking and
 * embeddings as the app, ranked by cosine similarity (what the Atlas index uses).
 * Useful to check the embeddings and to choose a minimum score. Uses the free embedding quota: one
 * embedding call per 32 chunks, plus one for the question.
 *
 * Run from backend/:
 *   npx tsx scripts/search-files.ts "date de l'audience" ../docs/demo-documents/*
 */
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { validate, type Env } from '../src/config/env.validation.js';
import { AiService } from '../src/modules/ai/ai.service.js';
import { splitIntoChunks } from '../src/modules/ai/document-chunks.js';
import { extractText } from '../src/modules/documents/text-extraction.js';

process.loadEnvFile('.env');

const [question, ...files] = process.argv.slice(2);
if (!question || files.length === 0) {
  console.error('Usage: npx tsx scripts/search-files.ts "<question>" <file.pdf|file.docx> [...]');
  process.exit(1);
}

const config = new ConfigService<Env, true>(validate(process.env));
const ai = new AiService(config);

type Scored = { file: string; index: number; text: string; score: number };
const scored: Scored[] = [];
const queryStart = Date.now();
const query = await ai.embedQuery(question);
console.log(`Question embedded in ${Date.now() - queryStart} ms (${query.length} dimensions)`);

for (const file of files) {
  const extension = extname(file).toLowerCase();
  const fileType = extension === '.pdf' ? 'PDF' : extension === '.docx' ? 'DOCX' : null;
  if (!fileType) continue;
  const text = await extractText(await readFile(file), fileType);
  const { chunks, truncated } = await splitIntoChunks(text);
  const start = Date.now();
  const vectors = await ai.embedPassages(chunks);
  console.log(
    `${basename(file)}: ${text.length} chars → ${chunks.length} chunks${truncated ? ' (cut)' : ''}, ` +
      `embedded in ${Date.now() - start} ms`,
  );
  vectors.forEach((vector, index) =>
    scored.push({ file: basename(file), index, text: chunks[index], score: cosine(query, vector) }),
  );
}

// Atlas reports (1 + cosine) / 2 for a cosine index: that's the scale of any minimum score.
console.log(`\nTop chunks for "${question}" (cosine · Atlas score):`);
for (const hit of scored.sort((a, b) => b.score - a.score).slice(0, 8)) {
  const excerpt = hit.text.replace(/\s+/g, ' ').slice(0, 110);
  console.log(`  ${hit.score.toFixed(3)} · ${((1 + hit.score) / 2).toFixed(3)}  ${hit.file} #${hit.index}  ${excerpt}…`);
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / Math.sqrt(normA * normB);
}
