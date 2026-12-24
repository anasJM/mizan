import { looseWordPattern } from '../../common/utils/mongo.js';

/** Positions in the passage: `end` is excluded, like `String.slice`. */
export type TextRange = { start: number; end: number };

export type PassageFocus = {
  /** The part that best matches the question; null when no word of it is in the passage. */
  focus: TextRange | null;
  /** The question's words (and the dates or amounts it asks for), in reading order. */
  matches: TextRange[];
};

/** About four lines on a computer. */
const FOCUS_LENGTH = 300;
const MAX_TERMS = 12;
const MAX_MATCHES = 60;
/** A date answers "quand ?" better than one more word of the question. */
const WORD_WEIGHT = 1;
const KIND_WEIGHT = 2;

/** Words of a question that say nothing about its subject (compared without accents). */
const STOPWORDS = new Set(
  (
    'au aux avec ce ces cet cette dans de des du elle elles en est et etait ete etre il ils je la le les leur leurs lui ma ' +
    'mais me mes mon ne nos notre nous on ont ou par pas pour que quel quelle quelles quels qui quoi sa sans se ses si son ' +
    'sont sur ta te tes ton tu un une vos votre vous comment pourquoi quand combien dossier document documents ' +
    'sont fait faire peut doit entre lors plus tout tous toute toutes date montant heure avoir ' +
    'من في على الى إلى عن ما ماذا متى هل هو هي هم كم كيف أي اي أين اين لماذا التي الذي الذين هذا هذه ذلك تلك مع بين كل قد لا أن ان إن او أو ثم بعد قبل'
  ).split(' '),
);

const MONTHS =
  'janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre|' +
  'يناير|فبراير|مارس|أبريل|ابريل|ماي|مايو|يونيو|يوليوز|يوليو|غشت|أغسطس|شتنبر|سبتمبر|أكتوبر|اكتوبر|نونبر|نوفمبر|دجنبر|ديسمبر';
const DIGIT = '[0-9٠-٩]';

/** What some questions ask for, whatever the language of the passage. */
const KINDS: { asked: RegExp; found: RegExp }[] = [
  {
    asked: /\b(?:dates?|quand|jours?|delais?|echeances?)\b|متى|تاريخ|موعد|أجل|اجل/iu,
    found: new RegExp(
      `${DIGIT}{1,2}(?:er)?\\s+(?:${MONTHS})(?:\\s+${DIGIT}{4})?|${DIGIT}{1,2}[/.-]${DIGIT}{1,2}[/.-]${DIGIT}{4}`,
      'giu',
    ),
  },
  {
    asked: /\bheures?\b|ساعة/iu,
    found: new RegExp(`${DIGIT}{1,2}\\s?(?:h|H|:|heures?)\\s?${DIGIT}{2}`, 'gu'),
  },
  {
    asked: /\b(?:montants?|combien|sommes?|prix|loyers?|honoraires|indemnites?|dommages)\b|كم|مبلغ|مبالغ|قيمة|تعويض|كراء|أجر|اجر/iu,
    found: new RegExp(`${DIGIT}[0-9٠-٩ \\u00a0\\u202f.,]*\\s?(?:DHS?|MAD|dirhams?|درهم|دراهم)`, 'giu'),
  },
];

/**
 * Which part of a passage to show for a question. A passage is found by meaning and begins where the
 * text was cut, often on a letterhead: its first lines rarely hold the answer. This looks for the
 * question's words (accents, plurals and Arabic articles ignored) and for what it asks (a date, a
 * time, an amount), then keeps the ~300 characters with the most of them. Plain code, no AI call: a
 * passage in another language than the question matches on dates and amounts only.
 */
export function focusPassage(question: string, text: string): PassageFocus {
  const found: (TextRange & { key: string; weight: number })[] = [];
  const collect = (key: string, weight: number, pattern: RegExp) => {
    for (const match of text.matchAll(pattern)) {
      const word = match[0].trimEnd();
      found.push({ start: match.index, end: match.index + word.length, key, weight });
    }
  };
  for (const term of questionTerms(question)) collect(term, WORD_WEIGHT, termPattern(term));
  const plain = withoutAccents(question);
  KINDS.forEach(({ asked, found: pattern }, index) => {
    if (asked.test(plain)) collect(`kind-${index}`, KIND_WEIGHT, pattern);
  });
  if (found.length === 0) return { focus: null, matches: [] };

  const segments = splitSegments(text);
  let best: { first: number; last: number; score: number } | null = null;
  for (let first = 0; first < segments.length; first++) {
    const keys = new Map<string, number>();
    for (let last = first; last < segments.length; last++) {
      if (last > first && segments[last].end - segments[first].start > FOCUS_LENGTH) break;
      for (const match of found) {
        if (match.start >= segments[last].start && match.start < segments[last].end) {
          keys.set(match.key, match.weight);
        }
      }
      const score = [...keys.values()].reduce((sum, weight) => sum + weight, 0);
      // As good but shorter: starts on the words that count, not on what comes before them.
      const shorter =
        best !== null && score === best.score && last - first < best.last - best.first;
      if (score > 0 && (best === null || score > best.score || shorter)) best = { first, last, score };
    }
  }
  if (!best) return { focus: null, matches: mergeRanges(found) };

  // Then what follows, up to the length shown.
  let { last } = best;
  const { start } = segments[best.first];
  while (last + 1 < segments.length && segments[last + 1].end - start <= FOCUS_LENGTH) last++;
  return { focus: { start, end: segments[last].end }, matches: mergeRanges(found) };
}

const withoutAccents = (text: string) =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC');

/** The words that carry the question's subject. */
function questionTerms(question: string): string[] {
  const words = question.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const terms = words
    .filter((word) => !STOPWORDS.has(word) && !STOPWORDS.has(withoutAccents(word)))
    .map(stem)
    .filter((word) => word.length >= 3 || /^\p{N}{2,}$/u.test(word));
  return [...new Set(terms)].slice(0, MAX_TERMS);
}

/** Enough of the word to find its plural and close forms: "audiences" → "audienc", "الجلسة" → "جلس". */
function stem(word: string): string {
  if (/\p{Script=Arabic}/u.test(word)) {
    const bare = word.replace(/^(?:[وفبك]?ال|لل)(?=.{3})/u, '');
    return bare.length > 3 ? bare.replace(/(?:ات|ة|ه)$/u, '') : bare;
  }
  if (/\p{N}/u.test(word)) return word;
  const singular = word.length > 4 ? word.replace(/(?:es|s|x|e)$/u, '') : word;
  return singular;
}

/** The whole word that starts with the stem, with an Arabic article or preposition before it. */
function termPattern(term: string): RegExp {
  const arabic = /\p{Script=Arabic}/u.test(term);
  const before = arabic ? '(?:[وفبكل]?(?:ال|لل)|[وفبكل])?' : '';
  return new RegExp(`(?<![\\p{L}\\p{N}])${before}${looseWordPattern(term)}[\\p{L}\\p{M}]*`, 'giu');
}

/** Lines and sentences, as positions; one longer than the focus is cut between two words. */
function splitSegments(text: string): TextRange[] {
  const segments: TextRange[] = [];
  for (const match of text.matchAll(/[^\n]+?(?:[.!?؟](?=\s)|(?=\n)|$)/gu)) {
    let start = match.index + (match[0].length - match[0].trimStart().length);
    const end = match.index + match[0].trimEnd().length;
    while (end - start > FOCUS_LENGTH) {
      const space = text.lastIndexOf(' ', start + FOCUS_LENGTH);
      const cut = space > start ? space : start + FOCUS_LENGTH;
      segments.push({ start, end: cut });
      start = text[cut] === ' ' ? cut + 1 : cut;
    }
    if (end > start) segments.push({ start, end });
  }
  return segments;
}

/** In reading order, overlaps joined ("21 janvier" found as a word and as a date). */
function mergeRanges(ranges: TextRange[]): TextRange[] {
  const merged: TextRange[] = [];
  for (const { start, end } of [...ranges].sort((a, b) => a.start - b.start || b.end - a.end)) {
    const previous = merged.at(-1);
    if (previous && start < previous.end) previous.end = Math.max(previous.end, end);
    else merged.push({ start, end });
  }
  return merged.slice(0, MAX_MATCHES);
}
