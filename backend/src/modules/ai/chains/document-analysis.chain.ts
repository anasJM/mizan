import { AiError, type AiService } from '../ai.service.js';
import {
  documentAnalysisModelSchema,
  prepareDocumentText,
  sanitizeAnalysis,
  type DocumentAnalysisResult,
} from '../document-analysis.js';
import { documentAnalysisPrompt } from '../prompts/document-analysis.prompt.js';

/**
 * Pipeline 1 for one document: prepare the text → one structured call → clean the answer.
 * Throws AiError (RATE_LIMIT, TIMEOUT, INVALID_OUTPUT, UNAVAILABLE).
 */
export async function analyzeDocument(
  ai: AiService,
  title: string,
  extractedText: string,
): Promise<{ analysis: DocumentAnalysisResult; truncated: boolean }> {
  const prepared = prepareDocumentText(title, extractedText);
  const raw = await ai.generateJson(
    documentAnalysisPrompt,
    documentAnalysisModelSchema,
    { title: prepared.title, text: prepared.text },
    'analyse_document',
  );
  const analysis = sanitizeAnalysis(raw);
  if (!analysis) throw new AiError('INVALID_OUTPUT', 'empty summary');
  return { analysis, truncated: prepared.truncated };
}
