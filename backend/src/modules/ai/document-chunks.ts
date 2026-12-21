import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';

/** Characters per chunk: about a paragraph, small enough for a precise excerpt. */
export const CHUNK_SIZE = 1000;
/** Repeated from the end of the previous chunk, so a sentence cut in two is still found. */
export const CHUNK_OVERLAP = 150;
/**
 * At most this many chunks per document (~170,000 characters). Each chunk stores 1024 numbers
 * (~8 KB), and the free Atlas cluster holds 500 MB; it also caps the embedding calls per document.
 */
export const MAX_CHUNKS = 200;

/**
 * Indexing runs that crashed or got unusable vectors (AI service errors don't count); then the
 * document isn't tried again (DocumentAnalysisWorker), nor counted as "pending" by the search.
 */
export const MAX_INDEX_ATTEMPTS = 3;

/**
 * Paragraphs first, then lines, then sentences (French and Arabic punctuation), then words.
 * Extracted text keeps its line breaks (documents/text-extraction.ts), so most cuts fall between
 * paragraphs.
 */
const SEPARATORS = ['\n\n', '\n', '. ', '? ', '! ', '؟ ', '; ', '؛ ', ', ', '، ', ' ', ''];

const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: CHUNK_SIZE,
  chunkOverlap: CHUNK_OVERLAP,
  separators: SEPARATORS,
});

/**
 * The splitter keeps a separator at the START of the next piece (". L'audience…"): drop that
 * leading punctuation so excerpts read cleanly.
 */
const LEADING_PUNCTUATION = /^[\s.?!؟;؛,،]+/u;

export type ChunkedText = {
  chunks: string[];
  /** The text had more than MAX_CHUNKS chunks: the end isn't searchable. */
  truncated: boolean;
};

/** Splits a document's extracted text into chunks to embed, in reading order. */
export async function splitIntoChunks(text: string): Promise<ChunkedText> {
  if (!text.trim()) return { chunks: [], truncated: false };
  const chunks = (await splitter.splitText(text))
    .map((chunk) => chunk.replace(LEADING_PUNCTUATION, '').trim())
    // Nothing left to search once the punctuation is gone (a page of dots, a lone comma).
    .filter((chunk) => /\p{L}|\p{N}/u.test(chunk));
  return { chunks: chunks.slice(0, MAX_CHUNKS), truncated: chunks.length > MAX_CHUNKS };
}
