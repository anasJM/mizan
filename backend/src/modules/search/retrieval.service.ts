import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { CaseAccessService } from '../access/case-access.service.js';
import { AiService } from '../ai/ai.service.js';
import { DocumentChunksService } from '../ai/document-chunks.service.js';
import { MAX_INDEX_ATTEMPTS } from '../ai/document-chunks.js';
import type { CaseStatus } from '../cases/cases.types.js';
import { clientDisplayName } from '../clients/client-name.js';
import type { ClientType } from '../clients/clients.types.js';
import { LegalDocument } from '../documents/schemas/legal-document.schema.js';
import type { AuthUser } from '../users/users.types.js';
import type { ScoredChunk } from './search-results.js';
import type { RetrievedDocument } from './search.types.js';

export type Retrieval = {
  /** Passages close to the question, best first; each one's document is in `documents`. */
  chunks: ScoredChunk[];
  /** The documents of those passages, by id. */
  documents: Map<string, RetrievedDocument>;
  /** Searched documents (with text) not indexed yet: they can't be found. */
  pendingCount: number;
};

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
 * The one way to find passages of documents by meaning, for the search page and the AI assistant.
 * It takes the user, not a list of cases: nobody can call it without the access check
 * (CaseAccessService), which is applied inside the vector search itself.
 */
@Injectable()
export class RetrievalService {
  constructor(
    @InjectModel(LegalDocument.name) private readonly documentModel: Model<LegalDocument>,
    private readonly caseAccess: CaseAccessService,
    private readonly ai: AiService,
    private readonly chunks: DocumentChunksService,
  ) {}

  /**
   * The `limit` passages closest to `question`, in one case (404 if it isn't the user's, the same
   * as a missing one) or in all of the user's cases. No case: empty, without an AI call.
   * Throws AiError when the embedding API fails; the caller turns it into its own message.
   */
  async retrieve(
    actor: AuthUser,
    question: string,
    { caseId, limit }: { caseId?: string; limit: number },
  ): Promise<Retrieval> {
    const caseIds = caseId
      ? [(await this.caseAccess.findAccessible(actor, caseId))._id]
      : (await this.caseAccess.getAccessibleCaseIds(actor)).map((id) => new Types.ObjectId(id));
    if (caseIds.length === 0) return { chunks: [], documents: new Map(), pendingCount: 0 };

    const [queryVector, pendingCount] = await Promise.all([
      this.ai.embedQuery(question),
      this.countPending(caseIds),
    ]);
    const hits = await this.chunks.search(queryVector, caseIds, limit);
    const documents = await this.findDocuments(
      hits.map((hit) => hit.document.toString()),
      caseIds,
    );

    const chunks = hits
      .map((hit) => ({
        documentId: hit.document.toString(),
        chunkIndex: hit.chunkIndex,
        text: hit.text,
        score: hit.score,
      }))
      .filter((chunk) => documents.has(chunk.documentId));
    return { chunks, documents, pendingCount };
  }

  /**
   * Documents with text still waiting for the index (being analysed, the embedding API was down,
   * or indexed with another model).
   */
  private countPending(caseIds: Types.ObjectId[]): Promise<number> {
    return this.documentModel.countDocuments({
      case: { $in: caseIds },
      textLength: { $gt: 0 },
      indexModel: { $ne: this.ai.embeddingId },
      indexAttempts: { $not: { $gte: MAX_INDEX_ATTEMPTS } },
    });
  }

  /**
   * Looks the documents up again, with the same case filter: a chunk left behind by a deleted
   * document never shows, and titles are always the current ones. Documents still indexed with
   * another model are left out: their scores mean nothing for this question's vector.
   */
  private async findDocuments(
    ids: string[],
    caseIds: Types.ObjectId[],
  ): Promise<Map<string, RetrievedDocument>> {
    if (ids.length === 0) return new Map();
    const found = await this.documentModel
      .find({
        _id: { $in: [...new Set(ids)] },
        case: { $in: caseIds },
        indexModel: this.ai.embeddingId,
      })
      .select('title fileType category language case client')
      .populate<Pick<FoundDocument, 'case' | 'client'>>([
        { path: 'case', select: 'reference title status' },
        { path: 'client', select: 'type firstName lastName companyName' },
      ])
      .lean<FoundDocument[]>();
    return new Map(found.map((doc) => [doc._id.toString(), toRetrievedDocument(doc)]));
  }
}

function toRetrievedDocument(doc: FoundDocument): RetrievedDocument {
  return {
    document: {
      id: doc._id.toString(),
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
  };
}
