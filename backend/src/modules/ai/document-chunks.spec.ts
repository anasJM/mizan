import { CHUNK_SIZE, MAX_CHUNKS, splitIntoChunks } from './document-chunks.js';

const frSentence = (i: number) =>
  `Phrase numéro ${i} : le tribunal de première instance examine les pièces déposées par les parties.`;
const arSentence = (i: number) =>
  `الجملة رقم ${i}، تنظر المحكمة الابتدائية في الوثائق المدلى بها من طرف الأطراف في الجلسة العلنية.`;

/** Whitespace-insensitive: chunks are trimmed and the splitter may drop the separator's space. */
const squash = (text: string) => text.replace(/\s+/g, '');

describe('splitIntoChunks', () => {
  it('returns no chunk for empty or blank text', async () => {
    expect(await splitIntoChunks('')).toEqual({ chunks: [], truncated: false });
    expect(await splitIntoChunks('  \n\n  ')).toEqual({ chunks: [], truncated: false });
  });

  it('keeps a short text as one chunk', async () => {
    const text = 'Convocation à l’audience du 21 janvier 2027 à 09h30.';
    expect(await splitIntoChunks(text)).toEqual({ chunks: [text], truncated: false });
  });

  it('cuts a long French text into chunks of at most CHUNK_SIZE characters, losing no sentence', async () => {
    const sentences = Array.from({ length: 60 }, (_, i) => frSentence(i));
    const { chunks, truncated } = await splitIntoChunks(sentences.join(' '));
    expect(truncated).toBe(false);
    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(CHUNK_SIZE);
    const all = squash(chunks.join(' '));
    // Each sentence's words survive (the full stop between two chunks may be dropped).
    for (const sentence of sentences) expect(all).toContain(squash(sentence.slice(0, -1)));
  });

  it('cuts between sentences and never starts a chunk with punctuation', async () => {
    const { chunks } = await splitIntoChunks(
      Array.from({ length: 40 }, (_, i) => frSentence(i)).join(' '),
    );
    for (const chunk of chunks) {
      expect(chunk).toMatch(/^Phrase numéro \d+/);
    }
  });

  it('repeats the end of a chunk at the start of the next (overlap)', async () => {
    const { chunks } = await splitIntoChunks(
      Array.from({ length: 40 }, (_, i) => frSentence(i)).join(' '),
    );
    for (let i = 1; i < chunks.length; i++) {
      const firstSentence = chunks[i].split('. ')[0];
      expect(chunks[i - 1]).toContain(firstSentence);
    }
  });

  it('splits Arabic text at sentence ends without cutting words', async () => {
    const sentences = Array.from({ length: 40 }, (_, i) => arSentence(i));
    const { chunks } = await splitIntoChunks(sentences.join(' '));
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(CHUNK_SIZE);
      expect(chunk).toMatch(/^الجملة رقم \d+/);
    }
  });

  it('cuts at paragraph breaks rather than inside a paragraph', async () => {
    // ~600 characters each: two don't fit in one chunk, one does.
    const paragraph = (i: number) =>
      Array.from({ length: 6 }, (_, j) => frSentence(i * 10 + j)).join(' ');
    const { chunks } = await splitIntoChunks([paragraph(1), paragraph(2), paragraph(3)].join('\n\n'));
    expect(chunks).toHaveLength(3);
    expect(chunks[1]).toBe(paragraph(2));
  });

  it('drops pieces with no letter or digit', async () => {
    const { chunks } = await splitIntoChunks(`${'.'.repeat(1500)}\n\nTexte utile.`);
    expect(chunks).toEqual(['Texte utile.']);
  });

  it(`keeps the first ${MAX_CHUNKS} chunks of a very long text and says it was cut`, async () => {
    const paragraphs = Array.from({ length: MAX_CHUNKS + 20 }, (_, i) =>
      Array.from({ length: 9 }, (_, j) => frSentence(i * 100 + j)).join(' '),
    );
    const { chunks, truncated } = await splitIntoChunks(paragraphs.join('\n\n'));
    expect(truncated).toBe(true);
    expect(chunks).toHaveLength(MAX_CHUNKS);
    expect(chunks[0]).toMatch(/^Phrase numéro 0 /);
  });
});
