import { focusPassage } from './passage-focus.js';

const LETTERHEAD =
  'DOCUMENT FICTIF - DÉMONSTRATION\nROYAUME DU MAROC\nMinistère de la Justice\nTribunal de commerce de Casablanca - Secrétariat-greffe\nDossier n° 1234/8206/2026\n\n';
const SUMMONS =
  LETTERHEAD +
  "Vous êtes invité à comparaître devant ce tribunal, sis boulevard des Exemples, dans l'affaire qui vous oppose à la société Les Arcades.\n" +
  "L'audience aura lieu le jeudi 21 janvier 2027 à 9 h 30, salle n° 3.\n" +
  'Le défaut de comparution n’empêche pas le tribunal de statuer.';

const shown = (question: string, text: string) => {
  const { focus, matches } = focusPassage(question, text);
  return {
    part: focus && text.slice(focus.start, focus.end),
    words: matches.map(({ start, end }) => text.slice(start, end)),
  };
};

describe('focusPassage', () => {
  it('shows the sentence that answers, not the letterhead', () => {
    const { part, words } = shown("Quelle est la date de l'audience ?", SUMMONS);
    expect(part).toMatch(/^L'audience aura lieu le jeudi 21 janvier 2027/);
    expect(words).toEqual(['audience', '21 janvier 2027']);
  });

  it('ignores accents and plurals', () => {
    expect(shown('echeances impayees', 'Une échéance impayée reste due.').words).toEqual(['échéance', 'impayée']);
  });

  it('finds Arabic words with or without their article', () => {
    const text = 'المملكة المغربية\nوزارة العدل\nتم تعيين جلسة علنية يوم 28 يناير 2027 بالقاعة رقم 5.';
    const { part, words } = shown('متى الجلسة؟', text);
    expect(part).toBe('تم تعيين جلسة علنية يوم 28 يناير 2027 بالقاعة رقم 5.');
    expect(words).toEqual(['جلسة', '28 يناير 2027']);
  });

  it('finds the date or the amount asked for in a passage of another language', () => {
    expect(shown("Date de l'audience", 'وزارة العدل\nيوم 28 يناير 2027 على الساعة 10:00').words).toEqual(['28 يناير 2027']);
    expect(shown('Quel montant est réclamé ?', 'الطلبات :\nأداء مبلغ 58.500 درهم').words).toEqual(['58.500 درهم']);
  });

  it('gives no focus when nothing of the question is there', () => {
    expect(focusPassage('testament', SUMMONS)).toEqual({ focus: null, matches: [] });
    expect(focusPassage('le de la', SUMMONS)).toEqual({ focus: null, matches: [] });
  });

  it('does not match inside another word', () => {
    expect(shown('bail', 'Le bailleur et son travail.').words).toEqual(['bailleur']);
    expect(shown('rat', 'Un contrat.').words).toEqual([]);
  });

  it('keeps the part short, even in a text without a line break', () => {
    const long = `${'mot '.repeat(400)}la clause résolutoire est acquise ${'fin '.repeat(200)}`;
    const { focus } = focusPassage('clause résolutoire', long);
    expect(focus!.end - focus!.start).toBeLessThanOrEqual(300);
    expect(long.slice(focus!.start, focus!.end)).toContain('clause résolutoire');
  });

  it('treats the question as text, not as a pattern', () => {
    expect(focusPassage('(a+)+$ [z', 'aaaa (a+)+$').matches).toEqual([]);
  });

  it('stays fast on a full-size passage', () => {
    const start = performance.now();
    for (let i = 0; i < 30; i++) focusPassage('montant du loyer et date de l’audience', SUMMONS.repeat(3).slice(0, 1000));
    expect(performance.now() - start).toBeLessThan(500);
  });
});
