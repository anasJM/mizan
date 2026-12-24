import { splitIntoChunks } from '../ai/document-chunks.js';
import { locatePassage } from './passage-location.js';

describe('locatePassage', () => {
  it('finds every passage made by the splitter, in French and Arabic', async () => {
    const text = Array.from(
      { length: 60 },
      (_, i) => `Article ${i} : le preneur verse le loyer. وجب أداء الكراء؛ المادة ${i}، والسلام.\n${i % 7 ? '' : '\n'}`,
    ).join('');
    const { chunks } = await splitIntoChunks(text);
    expect(chunks.length).toBeGreaterThan(3);
    chunks.forEach((chunk, index) => {
      const range = locatePassage(text, chunks.slice(0, index + 1));
      expect(range && text.slice(range.start, range.end)).toBe(chunk);
    });
  });

  it('gives the second place of a repeated passage', () => {
    const text = 'En-tête\nPremier article\nEn-tête\nSecond article';
    expect(locatePassage(text, ['En-tête', 'Premier article', 'En-tête'])).toEqual({ start: 24, end: 31 });
  });

  it('gives null for a passage that is not in the text, or no passage', () => {
    expect(locatePassage('Un texte', ['Un texte', 'absent'])).toBeNull();
    expect(locatePassage('Un texte', [])).toBeNull();
    expect(locatePassage('Un texte', [''])).toBeNull();
  });
});
