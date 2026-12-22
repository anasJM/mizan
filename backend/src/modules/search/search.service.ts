import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AiError } from '../ai/ai.service.js';
import type { AuthUser } from '../users/users.types.js';
import type { SemanticSearchDto } from './dto/semantic-search.dto.js';
import { RetrievalService, type Retrieval } from './retrieval.service.js';
import { groupSearchResults } from './search-results.js';
import {
  CHUNKS_PER_SEARCH,
  MAX_EXCERPTS_PER_DOCUMENT,
  MAX_RESULT_DOCUMENTS,
  MAX_SCORE_GAP,
  WEAK_SCORE,
  type SemanticSearchHit,
  type SemanticSearchResponse,
} from './search.types.js';

const AI_BUSY = 'Le service d’IA est saturé. Réessayez dans quelques minutes.';
const AI_UNAVAILABLE = 'La recherche IA est indisponible pour le moment. Réessayez dans un instant.';

/**
 * Semantic search page: passages of the user's documents that are close in meaning to a question,
 * in any language (a French question finds an Arabic passage), grouped by document.
 * RetrievalService finds them and applies the access rule.
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(private readonly retrieval: RetrievalService) {}

  async semantic(actor: AuthUser, dto: SemanticSearchDto): Promise<SemanticSearchResponse> {
    const { chunks, documents, pendingCount } = await this.retrieve(actor, dto);

    const grouped = groupSearchResults(
      chunks,
      new Set(documents.keys()),
      MAX_RESULT_DOCUMENTS,
      MAX_EXCERPTS_PER_DOCUMENT,
      MAX_SCORE_GAP,
    );
    const results: SemanticSearchHit[] = [];
    for (const { documentId, score, excerpts } of grouped) {
      const found = documents.get(documentId);
      if (found) results.push({ ...found, score, excerpts });
    }
    const weakMatch = results.length > 0 && results[0].score < WEAK_SCORE;
    return { results, weakMatch, pendingCount };
  }

  /** AI errors become French 429 / 503 messages. */
  private async retrieve(actor: AuthUser, dto: SemanticSearchDto): Promise<Retrieval> {
    try {
      return await this.retrieval.retrieve(actor, dto.q, { caseId: dto.case, limit: CHUNKS_PER_SEARCH });
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // The reason only: never the question (it can name a client).
      this.logger.warn(`Semantic search: embedding failed, ${error.message}`);
      if (error.reason === 'RATE_LIMIT') throw new HttpException(AI_BUSY, HttpStatus.TOO_MANY_REQUESTS);
      throw new ServiceUnavailableException(AI_UNAVAILABLE);
    }
  }
}
