import type { ChatTurn } from '../ai/rag.js';

/**
 * What a user may still read in their own old conversations. Unit tests: conversation-access.spec.ts.
 */
type StoredExchange = {
  question: string;
  answer: string;
  cases: { toString(): string }[];
};

/** Every case behind the answer must still be accessible (no case: "not found" answers). */
export function isAnswerVisible(
  exchange: Pick<StoredExchange, 'cases'>,
  accessibleCaseIds: ReadonlySet<string>,
): boolean {
  return exchange.cases.every((id) => accessibleCaseIds.has(id.toString()));
}

/** The conversation as given back to the AI: exchanges with a hidden answer are left out. */
export function visibleHistory(
  exchanges: StoredExchange[],
  accessibleCaseIds: ReadonlySet<string>,
): ChatTurn[] {
  return exchanges
    .filter((exchange) => isAnswerVisible(exchange, accessibleCaseIds))
    .flatMap((exchange): ChatTurn[] => [
      { role: 'user', content: exchange.question },
      { role: 'assistant', content: exchange.answer },
    ]);
}

/** The first question on one line, cut between words. */
export function conversationTitle(question: string, max: number): string {
  const line = question.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;
  const cut = line.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}
