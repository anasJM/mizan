import { AIMessage, HumanMessage } from '@langchain/core/messages';
import { AiError, type AiService } from '../ai.service.js';
import { ragPrompt } from '../prompts/rag.prompt.js';
import {
  checkAnswer,
  formatSources,
  prepareHistory,
  todayInMorocco,
  type ChatTurn,
  type CheckedAnswer,
  type RagSource,
} from '../rag.js';

/**
 * The "generate" half of the RAG chat: numbered passages + question → an answer with checked
 * citations. The "retrieve" half is RetrievalService (access-checked), then `selectPassages`.
 * Call it with at least one source: without any there is nothing to answer from.
 * Throws AiError.
 */
export async function answerFromSources(
  ai: AiService,
  question: string,
  sources: RagSource[],
  history: ChatTurn[],
): Promise<CheckedAnswer> {
  const raw = await ai.generateText(ragPrompt, {
    today: todayInMorocco(),
    history: prepareHistory(history).map((turn) =>
      turn.role === 'user' ? new HumanMessage(turn.content) : new AIMessage(turn.content),
    ),
    sources: formatSources(sources),
    question,
  });
  const checked = checkAnswer(raw, sources.length);
  if (!checked.answer) throw new AiError('INVALID_OUTPUT', 'empty answer');
  return checked;
}
