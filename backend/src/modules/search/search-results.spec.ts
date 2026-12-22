import { groupSearchResults, type ScoredChunk } from './search-results.js';

const chunk = (documentId: string, chunkIndex: number, score: number): ScoredChunk => ({
  documentId,
  chunkIndex,
  text: `${documentId}#${chunkIndex}`,
  score,
});

const all = new Set(['a', 'b', 'c']);

describe('groupSearchResults', () => {
  it('returns nothing for no chunks', () => {
    expect(groupSearchResults([], all, 10, 3, 1)).toEqual([]);
  });

  it('groups chunks by document, documents by their best chunk, excerpts best first', () => {
    const result = groupSearchResults(
      [chunk('a', 4, 0.7), chunk('b', 0, 0.9), chunk('a', 1, 0.8), chunk('c', 2, 0.6), chunk('b', 3, 0.65)],
      all,
      10,
      3,
      1,
    );
    expect(result.map((doc) => doc.documentId)).toEqual(['b', 'a', 'c']);
    expect(result[0]).toEqual({
      documentId: 'b',
      score: 0.9,
      excerpts: [
        { chunkIndex: 0, text: 'b#0', score: 0.9 },
        { chunkIndex: 3, text: 'b#3', score: 0.65 },
      ],
    });
    expect(result[1].excerpts.map((excerpt) => excerpt.chunkIndex)).toEqual([1, 4]);
  });

  it('drops chunks of documents that are not allowed (deleted, or not the user’s)', () => {
    const result = groupSearchResults([chunk('x', 0, 0.99), chunk('a', 0, 0.5)], all, 10, 3, 0.1);
    expect(result.map((doc) => doc.documentId)).toEqual(['a']);
  });

  it('keeps at most maxDocuments documents and maxExcerpts excerpts each', () => {
    const chunks = [
      chunk('a', 0, 0.9), chunk('a', 1, 0.89), chunk('a', 2, 0.88), chunk('a', 3, 0.87),
      chunk('b', 0, 0.8), chunk('c', 0, 0.7),
    ];
    const result = groupSearchResults(chunks, all, 2, 3, 1);
    expect(result.map((doc) => doc.documentId)).toEqual(['a', 'b']);
    expect(result[0].excerpts.map((excerpt) => excerpt.chunkIndex)).toEqual([0, 1, 2]);
  });

  it('ignores the same passage twice', () => {
    const result = groupSearchResults([chunk('a', 0, 0.9), chunk('a', 0, 0.9)], all, 10, 3, 1);
    expect(result[0].excerpts).toHaveLength(1);
  });

  it('leaves out documents far below the best one, but keeps the excerpts of the others', () => {
    const chunks = [chunk('a', 0, 0.75), chunk('a', 1, 0.55), chunk('b', 0, 0.68), chunk('c', 0, 0.6)];
    const result = groupSearchResults(chunks, all, 10, 3, 0.1);
    expect(result.map((doc) => doc.documentId)).toEqual(['a', 'b']);
    expect(result[0].excerpts).toHaveLength(2);
  });

  it('keeps weak results when the best one is weak too', () => {
    const result = groupSearchResults([chunk('a', 0, 0.55), chunk('b', 0, 0.5)], all, 10, 3, 0.1);
    expect(result).toHaveLength(2);
  });
});
