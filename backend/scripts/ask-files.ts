/**
 * RAG chat on local files, without the database: same extraction, chunking, embeddings, passage
 * choice, prompt and citation checks as the app. Several questions = one conversation (follow-ups).
 * Uses the free quotas: one embedding call per file and one or two per question, one LLM call per
 * question.
 *
 * Run from backend/ (questions first, then the files):
 *   npx tsx scripts/ask-files.ts "Quand a lieu l'audience ?" "Et dans quelle salle ?" ../docs/demo-documents/*
 */
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { validate, type Env } from '../src/config/env.validation.js';
import { AiService } from '../src/modules/ai/ai.service.js';
import { answerFromSources } from '../src/modules/ai/chains/rag.chain.js';
import { splitIntoChunks } from '../src/modules/ai/document-chunks.js';
import {
  addNeighbours,
  MAX_SOURCES,
  MAX_SOURCES_WITH_NEIGHBOURS,
  searchQueries,
  selectPassages,
  type ChatTurn,
  type RagSource,
} from '../src/modules/ai/rag.js';
import { extractText } from '../src/modules/documents/text-extraction.js';

process.loadEnvFile('.env');

const FILE_TYPES: Record<string, 'PDF' | 'DOCX'> = { '.pdf': 'PDF', '.docx': 'DOCX' };
const typeOf = (arg: string) => FILE_TYPES[extname(arg).toLowerCase()];
const args = process.argv.slice(2);
const files = args.filter(typeOf);
// Other files matched by a shell pattern (README.md) are not questions.
const questions = args.filter((arg) => !typeOf(arg) && !extname(arg).match(/^\.[a-z]{2,4}$/i));
if (questions.length === 0 || files.length === 0) {
  console.error('Usage: npx tsx scripts/ask-files.ts "<question>" ["<follow-up>"…] <file.pdf|file.docx> [...]');
  process.exit(1);
}

const ai = new AiService(new ConfigService<Env, true>(validate(process.env)));

const passages: (RagSource & { vector: number[] })[] = [];
for (const file of files) {
  const { chunks } = await splitIntoChunks(await extractText(await readFile(file), typeOf(file)));
  const vectors = await ai.embedPassages(chunks);
  chunks.forEach((text, chunkIndex) =>
    passages.push({ documentId: file, chunkIndex, text, title: basename(file), vector: vectors[chunkIndex] }),
  );
}
console.log(`${files.length} files, ${passages.length} passages`);

const history: ChatTurn[] = [];
for (const question of questions) {
  const start = Date.now();
  const vectors = await Promise.all(searchQueries(question, history).map((query) => ai.embedQuery(query)));
  const lists = vectors.map((query) =>
    passages
      .map((passage) => ({ passage, score: cosine(query, passage.vector) }))
      .sort((a, b) => b.score - a.score)
      .map(({ passage }) => passage),
  );
  const texts = new Map(passages.map((p) => [`${p.documentId}#${p.chunkIndex}`, p.text]));
  const sources = addNeighbours(selectPassages(lists, MAX_SOURCES), texts, MAX_SOURCES_WITH_NEIGHBOURS);
  const searched = Date.now();
  console.log(`\n### ${question}`);
  try {
    const { answer, cited } = await answerFromSources(ai, question, sources, history);
    console.log(answer);
    console.log(cited.length > 0 ? 'Sources :' : 'Sources : aucune citée');
    cited.forEach((promptNumber, index) => {
      const { title, chunkIndex } = sources[promptNumber - 1];
      console.log(`  [${index + 1}] ${title}, passage ${chunkIndex + 1}`);
    });
    history.push({ role: 'user', content: question }, { role: 'assistant', content: answer });
  } catch (error) {
    console.log(`FAILED ${error instanceof Error ? error.message : String(error)}`);
  }
  console.log(`(search ${searched - start} ms, answer ${Date.now() - searched} ms)`);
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
