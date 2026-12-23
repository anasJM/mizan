import { dateToDay } from '../../cases/deadline-dates.js';
import { AiError, type AiService } from '../ai.service.js';
import {
  formatCase,
  recommendationsModelSchema,
  sanitizeRecommendations,
  type CaseForRecommendations,
  type FormattedCase,
  type Recommendations,
} from '../case-recommendations.js';
import { caseRecommendationsPrompt } from '../prompts/case-recommendations.prompt.js';
import { todayInMorocco } from '../rag.js';

/**
 * Recommendations for one case: write the case as text → one structured call → clean the answer.
 * Call it with at least one analysed document. Throws AiError.
 */
export async function recommendForCase(
  ai: AiService,
  kase: CaseForRecommendations,
  now = new Date(),
): Promise<Recommendations & Pick<FormattedCase, 'used' | 'omittedCount'>> {
  const { text, used, omittedCount } = formatCase(kase, dateToDay(now));
  const raw = await ai.generateJson(
    caseRecommendationsPrompt,
    recommendationsModelSchema,
    { today: todayInMorocco(now), case: text },
    'recommandations_dossier',
    'interactive',
  );
  const recommendations = sanitizeRecommendations(raw, used.length);
  if (!recommendations) throw new AiError('INVALID_OUTPUT', 'no recommendation');
  return { ...recommendations, used, omittedCount };
}
