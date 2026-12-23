/**
 * Pure helpers of the RAG chat (chains/rag.chain.ts): which passages the model reads, how they are
 * written in the prompt, and what is kept of its answer. Unit tests: rag.spec.ts.
 */

/** A passage the model may use, with what it needs to name where it comes from. */
export type RagSource = {
  documentId: string;
  chunkIndex: number;
  text: string;
  title: string;
  caseReference?: string;
  clientName?: string;
};

export type ChatTurn = { role: 'user' | 'assistant'; content: string };

/** Passages chosen per answer, by closeness to the question. */
export const MAX_SOURCES = 12;
/** With their neighbours (`addNeighbours`): at most ~24,000 characters. */
export const MAX_SOURCES_WITH_NEIGHBOURS = 24;

/** The last 3 exchanges (question + answer) are given back to the model. */
const MAX_HISTORY_TURNS = 6;
const MAX_HISTORY_CHARS = 1_000;
const MAX_ANSWER_CHARS = 6_000;

/**
 * What to search for: the question and, in a conversation, also the previous question + this one.
 * "Et dans quelle salle ?" finds nothing alone, but a new subject must still be found on its own:
 * both searches run, and `selectPassages` takes from each in turn.
 */
export function searchQueries(question: string, history: ChatTurn[]): string[] {
  const previous = history.findLast((turn) => turn.role === 'user')?.content;
  return previous ? [question, `${previous}\n${question}`] : [question];
}

/**
 * The passages for the prompt: the best of each list in turn (each list is best first), without the
 * same passage twice, nor the same text twice (one file uploaded several times would otherwise
 * fill every place).
 */
export function selectPassages<T extends Passage>(
  lists: T[][],
  limit: number,
): T[] {
  const selected: T[] = [];
  const seen = new Set<string>();
  const longest = Math.max(0, ...lists.map((list) => list.length));
  for (let rank = 0; rank < longest; rank++) {
    for (const list of lists) {
      if (selected.length >= limit) return selected;
      const passage = list[rank];
      if (!passage) continue;
      const id = passageKey(passage.documentId, passage.chunkIndex);
      const text = oneLine(passage.text);
      if (seen.has(id) || seen.has(text)) continue;
      seen.add(id).add(text);
      selected.push(passage);
    }
  }
  return selected;
}

type Passage = { documentId: string; chunkIndex: number; text: string };

const passageKey = (documentId: string, chunkIndex: number) => `${documentId}#${chunkIndex}`;

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The passages just before and after each selected one, best first, without the selected ones. */
export function neighbourPositions(selected: Passage[]): { documentId: string; chunkIndex: number }[] {
  const seen = new Set(selected.map((passage) => passageKey(passage.documentId, passage.chunkIndex)));
  const positions: { documentId: string; chunkIndex: number }[] = [];
  for (const { documentId, chunkIndex } of selected) {
    for (const neighbour of [chunkIndex - 1, chunkIndex + 1]) {
      const key = passageKey(documentId, neighbour);
      if (neighbour < 0 || seen.has(key)) continue;
      seen.add(key);
      positions.push({ documentId, chunkIndex: neighbour });
    }
  }
  return positions;
}

/**
 * Adds the neighbours of the selected passages, up to `limit` in all. A list cut between two
 * passages ("90 000 DH de loyers" | "10 000 DH de dommages-intérêts") would otherwise give an
 * answer that looks complete and isn't: the model can't know that something is missing.
 * The best document comes first, and each document is in reading order.
 * `texts`: by "documentId#chunkIndex" (DocumentChunksService.findTexts); a position without a text
 * is past the end of its document.
 */
export function addNeighbours<T extends Passage>(
  selected: T[],
  texts: ReadonlyMap<string, string>,
  limit: number,
): T[] {
  const byDocument = new Map<string, T[]>();
  for (const passage of selected) {
    byDocument.set(passage.documentId, [...(byDocument.get(passage.documentId) ?? []), passage]);
  }
  let count = selected.length;
  const read = new Set(selected.map((passage) => oneLine(passage.text))); // copies of one file
  for (const { documentId, chunkIndex } of neighbourPositions(selected)) {
    if (count >= limit) break;
    const passages = byDocument.get(documentId);
    const text = texts.get(passageKey(documentId, chunkIndex));
    if (!passages || text === undefined || read.has(oneLine(text))) continue;
    read.add(oneLine(text));
    passages.push({ ...passages[0], chunkIndex, text });
    count++;
  }
  return [...byDocument.values()].flatMap((passages) =>
    passages.sort((a, b) => a.chunkIndex - b.chunkIndex),
  );
}

/** `<source …>` and `</source>` in any case. */
const SOURCE_TAG = /<\s*\/?\s*source\b[^>]*>/gi;

/**
 * The numbered passages as the model reads them. Their own `<source>` tags are removed, so a file
 * can't close its data block and add instructions after it.
 */
export function formatSources(sources: RagSource[]): string {
  return sources
    .map((source, index) => {
      const origin = [
        `Document : ${source.title}`,
        source.caseReference && `Dossier : ${source.caseReference}`,
        source.clientName && `Client : ${source.clientName}`,
      ]
        .filter(Boolean)
        .join(' | ');
      return `<source numero="${index + 1}">\n${clean(origin)}\n${clean(source.text)}\n</source>`;
    })
    .join('\n\n');
}

function clean(text: string): string {
  return text.replace(SOURCE_TAG, ' ').trim();
}

/**
 * The last exchanges, shortened. Old citations are removed: [2] pointed to another list of
 * passages, and the model would copy it.
 */
export function prepareHistory(history: ChatTurn[]): ChatTurn[] {
  return history.slice(-MAX_HISTORY_TURNS).map(({ role, content }) => ({
    role,
    content: (role === 'assistant' ? content.replace(CITATION, '') : content).slice(0, MAX_HISTORY_CHARS),
  }));
}

const DIGITS = '[0-9٠-٩]{1,2}';
const LABEL = '(?:sources?|المصدر|مصدر)?\\s*';
/** [1], [1, 2], [1-3], [Source 1], [١], 【1】, with the spaces before. Longer numbers ([2026]) aren't citations. */
const CITATION = new RegExp(
  `[ \\t]*[[【]\\s*(${LABEL}${DIGITS}(?:\\s*(?:[,،;؛–-]|et|و)\\s*${LABEL}${DIGITS})*)\\s*[\\]】]`,
  'giu',
);

export type CheckedAnswer = {
  answer: string;
  /** The cited sources, by their number in the prompt: [1] in the answer is `cited[0]`. */
  cited: number[];
};

/**
 * Cleans the model's answer: every citation becomes [1] or [1][2], numbers that match no source are
 * removed, leftover reasoning and Markdown bold too (the page shows plain text). Sources are
 * renumbered from 1 in order of appearance: an answer whose only source is "[7]" looks wrong.
 */
export function checkAnswer(raw: string, sourceCount: number): CheckedAnswer {
  const cited: number[] = [];
  const answer = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\*\*/g, '')
    .replace(CITATION, (match: string, inside: string) => {
      const numbers = citedNumbers(inside).filter((number) => number >= 1 && number <= sourceCount);
      if (numbers.length === 0) return '';
      numbers.forEach((number) => {
        if (!cited.includes(number)) cited.push(number);
      });
      const spaces = /^[ \t]*/.exec(match)?.[0] ?? '';
      return spaces + numbers.map((number) => `[${cited.indexOf(number) + 1}]`).join('');
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_ANSWER_CHARS);
  return { answer, cited };
}

/** "1, 3" → [1, 3]; "2-4" → [2, 3, 4]; Arabic digits are read too. */
function citedNumbers(inside: string): number[] {
  const latin = inside.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660));
  const numbers = new Set<number>();
  for (const [, from, to] of latin.matchAll(/(\d+)(?:\s*[–-]\s*(\d+))?/g)) {
    const start = Number(from);
    const end = to === undefined ? start : Number(to);
    for (let number = Math.min(start, end); number <= Math.max(start, end); number++) numbers.add(number);
  }
  return [...numbers];
}

/** The prompt's "not found" sentence, for when there is no passage at all (so no AI call). */
export function notFoundAnswer(question: string): string {
  return /\p{Script=Arabic}/u.test(question)
    ? 'لا أجد هذه المعلومة في الوثائق.'
    : 'Je ne trouve pas cette information dans les documents.';
}

/** "mardi 22 décembre 2026", in Morocco: the model needs it for "la prochaine audience". */
export function todayInMorocco(now = new Date()): string {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'Africa/Casablanca' }).format(now);
}
