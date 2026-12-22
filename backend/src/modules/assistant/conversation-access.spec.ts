import { conversationTitle, isAnswerVisible, visibleHistory } from './conversation-access.js';

describe('isAnswerVisible', () => {
  it('needs access to every case behind the answer', () => {
    expect(isAnswerVisible({ cases: ['a', 'b'] }, new Set(['a', 'b', 'c']))).toBe(true);
    expect(isAnswerVisible({ cases: ['a', 'b'] }, new Set(['a']))).toBe(false);
    expect(isAnswerVisible({ cases: ['a'] }, new Set())).toBe(false);
  });

  it('shows an answer written without any document', () => {
    expect(isAnswerVisible({ cases: [] }, new Set())).toBe(true);
  });
});

describe('visibleHistory', () => {
  it('leaves hidden exchanges out, question included', () => {
    const exchanges = [
      { question: 'Q1', answer: 'A1', cases: ['lost'] },
      { question: 'Q2', answer: 'A2', cases: ['mine'] },
    ];
    expect(visibleHistory(exchanges, new Set(['mine']))).toEqual([
      { role: 'user', content: 'Q2' },
      { role: 'assistant', content: 'A2' },
    ]);
  });
});

describe('conversationTitle', () => {
  it('keeps a short question, on one line', () => {
    expect(conversationTitle(' Quand a lieu\nl’audience ? ', 80)).toBe('Quand a lieu l’audience ?');
  });

  it('cuts a long one between words', () => {
    expect(conversationTitle('Quelles pièces le client doit-il envoyer', 20)).toBe('Quelles pièces le…');
    expect(conversationTitle('x'.repeat(50), 20)).toHaveLength(20);
  });
});
