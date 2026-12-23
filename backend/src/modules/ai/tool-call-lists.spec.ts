import { parseListTexts } from './tool-call-lists.js';

describe('parseListTexts', () => {
  it('reads a list sent as text, with or without the closing brace of the object', () => {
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

  it('puts back the fields swallowed by the first list', () => {
    expect(
      parseListTexts({
        nextSteps:
          '[{"text": "Demander le certificat", "documents": [1]}], "missingDocuments": [], "risks": [{"text": "Preuve", "documents": [2]}]}',
      }),
    ).toEqual({
      nextSteps: [{ text: 'Demander le certificat', documents: [1] }],
      missingDocuments: [],
      risks: [{ text: 'Preuve', documents: [2] }],
    });
  });

  it('leaves everything else unchanged', () => {
    const args = {
      list: [{ text: 'a' }],
      sentence: 'Voir le bail [1]',
      startsWithBracket: '[1] renvoie au bail',
      cut: '[{"text": "coup',
      number: 3,
      nothing: null,
    };
    expect(parseListTexts(args)).toEqual(args);
  });
});
