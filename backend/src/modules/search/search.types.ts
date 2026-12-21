import type { CaseStatus } from '../cases/cases.types.js';
import type {
  DocumentCategory,
  DocumentFileType,
  DocumentLanguage,
} from '../documents/documents.types.js';

/** At most this many documents per search, each with its best excerpts. */
export const MAX_RESULT_DOCUMENTS = 10;
export const MAX_EXCERPTS_PER_DOCUMENT = 3;
/** Chunks asked from the vector index: enough to fill 10 documents when some have several hits. */
export const CHUNKS_PER_SEARCH = 30;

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

/** One document in the results, with its best passages (best first). */
export type SemanticSearchHit = {
  document: {
    id: string;
    title: string;
    fileType: DocumentFileType;
    category?: DocumentCategory;
    language?: DocumentLanguage;
  };
  case: { id: string; reference: string; title: string; status: CaseStatus } | null;
  client: { id: string; displayName: string } | null;
  /** Its best passage's score: results are sorted by it. */
  score: number;
  excerpts: SearchExcerpt[];
};

/** `POST /search/semantic`. */
export type SemanticSearchResponse = {
  results: SemanticSearchHit[];
  /** Searched documents (with text) not indexed yet: they can't appear in the results. */
  pendingCount: number;
};
