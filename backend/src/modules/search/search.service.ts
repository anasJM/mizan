import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { CaseAccessService } from '../access/case-access.service.js';
import { AiError, AiService } from '../ai/ai.service.js';
import { DocumentChunksService } from '../ai/document-chunks.service.js';
import { MAX_INDEX_ATTEMPTS } from '../ai/document-chunks.js';
import type { CaseStatus } from '../cases/cases.types.js';
import { clientDisplayName } from '../clients/client-name.js';
import type { ClientType } from '../clients/clients.types.js';
import { LegalDocument } from '../documents/schemas/legal-document.schema.js';
import type { AuthUser } from '../users/users.types.js';
import type { SemanticSearchDto } from './dto/semantic-search.dto.js';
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

type FoundDocument = Pick<LegalDocument, 'title' | 'fileType' | 'category' | 'language'> & {
  _id: Types.ObjectId;
  case: { _id: Types.ObjectId; reference: string; title: string; status: CaseStatus } | null;
  client: {
    _id: Types.ObjectId;
    type: ClientType;
    firstName?: string;
    lastName?: string;
    companyName?: string;
  } | null;
};

/**
 * Semantic search: passages of the user's documents that are close in meaning to a question,
 * in any language (a French question finds an Arabic passage). Always limited to the cases the
 * user can access (CaseAccessService), inside the vector search itself.
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    @InjectModel(LegalDocument.name) private readonly documentModel: Model<LegalDocument>,
    private readonly caseAccess: CaseAccessService,
    private readonly ai: AiService,
    private readonly chunks: DocumentChunksService,
  ) {}

  async semantic(actor: AuthUser, dto: SemanticSearchDto): Promise<SemanticSearchResponse> {
    // One case (404 if it isn't the user's, the same as a missing one), or all of theirs.
    const caseIds = dto.case
      ? [(await this.caseAccess.findAccessible(actor, dto.case))._id]
      : (await this.caseAccess.getAccessibleCaseIds(actor)).map((id) => new Types.ObjectId(id));
    if (caseIds.length === 0) return { results: [], weakMatch: false, pendingCount: 0 };

    const [queryVector, pendingCount] = await Promise.all([
      this.embedQuery(dto.q),
      // Documents with text still waiting for the index (being analysed, the embedding API was
      // down, or indexed with another model).
      this.documentModel.countDocuments({
        case: { $in: caseIds },
        textLength: { $gt: 0 },
        indexModel: { $ne: this.ai.embeddingId },
        indexAttempts: { $not: { $gte: MAX_INDEX_ATTEMPTS } },
      }),
    ]);

    const hits = await this.chunks.search(queryVector, caseIds, CHUNKS_PER_SEARCH);
    if (hits.length === 0) return { results: [], weakMatch: false, pendingCount };

    // Look the documents up again, with the same case filter: a chunk left behind by a deleted
    // document never shows, and titles are always the current ones. Documents still indexed with
    // another model are left out: their scores mean nothing for this question's vector.
    const documents = await this.documentModel
      .find({
        _id: { $in: [...new Set(hits.map((hit) => hit.document.toString()))] },
        case: { $in: caseIds },
        indexModel: this.ai.embeddingId,
      })
      .select('title fileType category language case client')
      .populate<Pick<FoundDocument, 'case' | 'client'>>([
        { path: 'case', select: 'reference title status' },
        { path: 'client', select: 'type firstName lastName companyName' },
      ])
      .lean<FoundDocument[]>();
    const byId = new Map(documents.map((doc) => [doc._id.toString(), doc]));

    const grouped = groupSearchResults(
      hits.map((hit) => ({
        documentId: hit.document.toString(),
        chunkIndex: hit.chunkIndex,
        text: hit.text,
        score: hit.score,
      })),
      new Set(byId.keys()),
      MAX_RESULT_DOCUMENTS,
      MAX_EXCERPTS_PER_DOCUMENT,
      MAX_SCORE_GAP,
    );

    const results: SemanticSearchHit[] = [];
    for (const { documentId, score, excerpts } of grouped) {
      const doc = byId.get(documentId);
      if (!doc) continue;
      results.push({
        document: {
          id: documentId,
          title: doc.title,
          fileType: doc.fileType,
          ...(doc.category && { category: doc.category }),
          ...(doc.language && { language: doc.language }),
        },
        case: doc.case
          ? {
              id: doc.case._id.toString(),
              reference: doc.case.reference,
              title: doc.case.title,
              status: doc.case.status,
            }
          : null,
        client: doc.client
          ? { id: doc.client._id.toString(), displayName: clientDisplayName(doc.client) }
          : null,
        score,
        excerpts,
      });
    }
    const weakMatch = results.length > 0 && results[0].score < WEAK_SCORE;
    return { results, weakMatch, pendingCount };
  }

  /** The question's embedding (query mode). AI errors become French 429 / 503 messages. */
  private async embedQuery(question: string): Promise<number[]> {
    try {
      return await this.ai.embedQuery(question);
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // The reason only: never the question (it can name a client).
      this.logger.warn(`Semantic search: embedding failed, ${error.message}`);
      if (error.reason === 'RATE_LIMIT') throw new HttpException(AI_BUSY, HttpStatus.TOO_MANY_REQUESTS);
      throw new ServiceUnavailableException(AI_UNAVAILABLE);
    }
  }
}
