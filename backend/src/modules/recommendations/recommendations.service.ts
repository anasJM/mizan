import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { toAiHttpException } from '../ai/ai-http-error.js';
import { AiError, AiService } from '../ai/ai.service.js';
import type { Suggestion } from '../ai/case-recommendations.js';
import { recommendForCase } from '../ai/chains/case-recommendations.chain.js';
import { EventsService } from '../calendar/events.service.js';
import { CasesService } from '../cases/cases.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import type { AuthUser } from '../users/users.types.js';
import type { RecommendationsView, SuggestionView } from './recommendations.types.js';

const CASE_IS_ARCHIVED = 'Ce dossier est archivé. Restaurez-le pour l’analyser.';
const NO_ANALYZED_DOCUMENT =
  'Aucun document analysé dans ce dossier. Ajoutez un document et attendez la fin de son analyse.';
const AI_UNAVAILABLE = 'L’analyse IA est indisponible pour le moment. Réessayez dans un instant.';

/**
 * "Analyse IA" of a case: suggested next steps, missing documents and risks. Reads through the
 * services of each feature, which all check the access to the case. Nothing is stored.
 */
@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    private readonly casesService: CasesService,
    private readonly eventsService: EventsService,
    private readonly documentsService: DocumentsService,
    private readonly ai: AiService,
  ) {}

  /** 404 when the case isn't the user's, 400 when there is nothing to analyse, before any AI call. */
  async recommend(actor: AuthUser, caseId: string): Promise<RecommendationsView> {
    const kase = await this.casesService.findOne(actor, caseId);
    if (kase.status === 'ARCHIVED') throw new BadRequestException(CASE_IS_ARCHIVED);

    const [events, documents] = await Promise.all([
      this.eventsService.listForCase(actor, caseId),
      this.documentsService.listAnalyses(actor, caseId),
    ]);
    const analyzed = documents.flatMap(({ id, title, category, analysis }) =>
      analysis
        ? [
            {
              id,
              title,
              // The user's category when there is one, otherwise the AI's.
              category: category ?? analysis.category,
              summary: analysis.summary,
              keyPoints: analysis.keyPoints,
              extractedDates: analysis.extractedDates,
            },
          ]
        : [],
    );
    if (analyzed.length === 0) throw new BadRequestException(NO_ANALYZED_DOCUMENT);
    const notAnalyzed = documents.filter((document) => !document.analysis);

    try {
      const { nextSteps, missingDocuments, risks, used, omittedCount } = await recommendForCase(
        this.ai,
        {
          title: kase.title,
          type: kase.type,
          status: kase.status,
          clientName: kase.client?.displayName,
          opposingParty: kase.opposingParty,
          court: kase.court,
          description: kase.description,
          deadlines: kase.deadlines,
          events,
          documents: analyzed,
          otherDocumentTitles: notAnalyzed.map((document) => document.title),
        },
      );
      // Ids and titles come from our own list, never from the model.
      const toView = ({ text, documentIndexes }: Suggestion): SuggestionView => ({
        text,
        documents: documentIndexes.map((index) => ({
          id: used[index].id,
          title: used[index].title,
        })),
      });
      return {
        nextSteps: nextSteps.map(toView),
        missingDocuments: missingDocuments.map(toView),
        risks: risks.map(toView),
        documentCount: used.length,
        notAnalyzedCount: notAnalyzed.length,
        omittedCount,
        generatedAt: new Date(),
      };
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // The reason only: never the case's content.
      this.logger.warn(`Case ${caseId}: no recommendations, ${error.message}`);
      throw toAiHttpException(error, AI_UNAVAILABLE);
    }
  }
}
