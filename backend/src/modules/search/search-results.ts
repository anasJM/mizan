import type { SearchExcerpt } from './search.types.js';

/** A chunk returned by the vector index, document id as a string. */
export type ScoredChunk = { documentId: string; chunkIndex: number; text: string; score: number };

export type GroupedDocument = { documentId: string; score: number; excerpts: SearchExcerpt[] };

/**
 * Chunks (any order) → documents, best first, each with its best excerpts (best first).
 * A document's score is its best excerpt's; documents more than `maxScoreGap` below the best one
 * are left out. Chunks whose document isn't in `allowed` are dropped:
 * a deleted document (leftover chunks) or, as a second check, one outside the user's cases.
 */
export function groupSearchResults(
  chunks: ScoredChunk[],
  allowed: ReadonlySet<string>,
  maxDocuments: number,
  maxExcerpts: number,
  maxScoreGap: number,
): GroupedDocument[] {
  const byDocument = new Map<string, SearchExcerpt[]>();
  for (const chunk of [...chunks].sort((a, b) => b.score - a.score)) {
    if (!allowed.has(chunk.documentId)) continue;
    const excerpts = byDocument.get(chunk.documentId) ?? [];
    // The same passage twice (overlapping runs) adds nothing.
    if (excerpts.some((excerpt) => excerpt.chunkIndex === chunk.chunkIndex)) continue;
    excerpts.push({ chunkIndex: chunk.chunkIndex, text: chunk.text, score: chunk.score });
    byDocument.set(chunk.documentId, excerpts);
  }
  // Map keeps insertion order, and documents were inserted in order of their best chunk.
  const documents = [...byDocument.entries()].map(([documentId, excerpts]) => ({
    documentId,
    score: excerpts[0].score,
    excerpts: excerpts.slice(0, maxExcerpts),
  }));
  return documents
    .filter((doc) => documents[0].score - doc.score <= maxScoreGap)
    .slice(0, maxDocuments);
}
