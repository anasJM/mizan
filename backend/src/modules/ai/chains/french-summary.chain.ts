import { z } from 'zod';
import { AiError, type AiService } from '../ai.service.js';
import { cleanKeyPoints, cleanSummary } from '../document-analysis.js';
import { frenchSummaryPrompt } from '../prompts/french-summary.prompt.js';

const schema = z.object({
  summary: z.string().describe('Le résumé, en français'),
  keyPoints: z.array(z.string()).nullish().describe('Les points clés, en français, dans le même ordre'),
});

export type SummaryText = { summary: string; keyPoints: string[] };

/** `<resume>`, `</points>`… in any case: the summary comes from a file, it must not close its block. */
const DATA_TAG = /<\s*\/?\s*(?:resume|points)\b[^>]*>/gi;

/**
 * The summary of a document written in another language, in French. Translated from the summary, not
 * from the document: the two versions then say the same thing, and one short call is enough.
 * Someone is waiting. Throws AiError.
 */
export async function translateSummary(ai: AiService, { summary, keyPoints }: SummaryText): Promise<SummaryText> {
  const raw = await ai.generateJson(
    frenchSummaryPrompt,
    schema,
    {
      summary: summary.replace(DATA_TAG, ' '),
      keyPoints: keyPoints.map((point) => `- ${point.replace(DATA_TAG, ' ')}`).join('\n') || '(aucun)',
      count: String(keyPoints.length),
    },
    'resume_en_francais',
    'interactive',
  );
  const french = { summary: cleanSummary(raw.summary), keyPoints: cleanKeyPoints(raw.keyPoints) };
  if (!french.summary) throw new AiError('INVALID_OUTPUT', 'empty summary');
  // A point lost on the way would look like a complete translation.
  if (french.keyPoints.length !== keyPoints.length) {
    throw new AiError('INVALID_OUTPUT', `${french.keyPoints.length} key points for ${keyPoints.length}`);
  }
  return french;
}
