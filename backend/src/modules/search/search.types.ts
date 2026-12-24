import type { CaseStatus } from '../cases/cases.types.js';
import type {
  DocumentCategory,
  DocumentFileType,
  DocumentLanguage,
} from '../documents/documents.types.js';

import type { PassageFocus } from './passage-focus.js';

/** At most this many documents per search, each with its best excerpts. */
export const MAX_RESULT_DOCUMENTS = 10;
export const MAX_EXCERPTS_PER_DOCUMENT = 3;
/** Chunks asked from the vector index: enough to fill 10 documents when some have several hits. */
export const CHUNKS_PER_SEARCH = 30;

/**
 * Scores measured on the demo documents (Jina, 22 Dec 2026): right answers from 0.55 to 0.77,
 * subjects found in no document up to 0.62. They overlap, so no fixed minimum can separate them:
 * the list is trimmed relative to its best result, and a weak best result only gets a warning.
 * To measure again after a change of embedding model (scripts/search-files.ts).
 */
/** Documents scoring this much below the best one are left out. */
export const MAX_SCORE_GAP = 0.1;
/** Best score under this: the page warns that nothing is really close. Nothing is hidden. */
export const WEAK_SCORE = 0.6;

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 500;

/** A passage of the document that matches the question. */
export type SearchExcerpt = {
  /** Position of the passage in the document, from 0. */
  chunkIndex: number;
  text: string;
  /** Similarity from 0 to 1 (Atlas's (1 + cosine) / 2). */
  score: number;
};

/** A document found by a search, with its case and client. */
export type RetrievedDocument = {
  document: {
    id: string;
    title: string;
    fileType: DocumentFileType;
    category?: DocumentCategory;
    language?: DocumentLanguage;
  };
  case: { id: string; reference: string; title: string; status: CaseStatus } | null;
  client: { id: string; displayName: string } | null;
};

/** One document in the results, with its best passages (best first) and what to show of each. */
export type SemanticSearchHit = RetrievedDocument & {
  /** Its best passage's score: results are sorted by it. */
  score: number;
  excerpts: (SearchExcerpt & PassageFocus)[];
};

/** `POST /search/semantic`. */
export type SemanticSearchResponse = {
  results: SemanticSearchHit[];
  /** Even the best result is a weak match: shown with a warning. False when there is none. */
  weakMatch: boolean;
  /** Searched documents (with text) not indexed yet: they can't appear in the results. */
  pendingCount: number;
};
