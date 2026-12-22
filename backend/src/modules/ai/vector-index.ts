/**
 * The Atlas Vector Search index on document chunks. Shared by scripts/create-vector-index.ts
 * (creates it) and the app (warns at startup when it's missing, because $vectorSearch on a missing
 * index returns no results and no error).
 */
export const CHUNK_COLLECTION = 'documentchunks';
export const VECTOR_INDEX_NAME = 'chunk_vector_index';

export type VectorIndexField =
  | { type: 'vector'; path: string; numDimensions: number; similarity: 'cosine' }
  | { type: 'filter'; path: string };

/**
 * `embedding` holds the vectors; `case` and `document` are filter fields, so a search can be
 * limited to the user's accessible cases inside $vectorSearch itself (before the top results are
 * chosen, not after).
 */
export function vectorIndexDefinition(dimensions: number): { fields: VectorIndexField[] } {
  return {
    fields: [
      { type: 'vector', path: 'embedding', numDimensions: dimensions, similarity: 'cosine' },
      { type: 'filter', path: 'case' },
      { type: 'filter', path: 'document' },
    ],
  };
}
