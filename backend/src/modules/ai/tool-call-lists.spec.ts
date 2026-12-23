import { parseListTexts } from './tool-call-lists.js';

describe('parseListTexts', () => {
  it('reads a list sent as text, even with an extra brace after it', () => {
    expect(
      parseListTexts({
        clean: '[{"text": "Relire [le bail]", "documents": [1]}]',
        extraBrace: ' [{"text": "Relire", "documents": [1, 2]}]}',
        empty: '[]',
      }),
    ).toEqual({
      clean: [{ text: 'Relire [le bail]', documents: [1] }],
      extraBrace: [{ text: 'Relire', documents: [1, 2] }],
      empty: [],
    });
  });

  it('leaves everything else unchanged', () => {
    const args = {
      list: [{ text: 'a' }],
      sentence: 'Voir le bail [1]',
      cut: '[{"text": "coup',
      number: 3,
      nothing: null,
    };
    expect(parseListTexts(args)).toEqual(args);
  });
});
