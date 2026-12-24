import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { CaseAccessService } from '../access/case-access.service.js';
import { toAiHttpException } from '../ai/ai-http-error.js';
import { AiError, AiService } from '../ai/ai.service.js';
import { answerFromSources } from '../ai/chains/rag.chain.js';
import { DocumentChunksService } from '../ai/document-chunks.service.js';
import {
  addNeighbours,
  MAX_SOURCES,
  MAX_SOURCES_WITH_NEIGHBOURS,
  neighbourPositions,
  notFoundAnswer,
  searchQueries,
  selectPassages,
  type ChatTurn,
} from '../ai/rag.js';
import { Case } from '../cases/schemas/case.schema.js';
import { LegalDocument } from '../documents/schemas/legal-document.schema.js';
import { RetrievalService } from '../search/retrieval.service.js';
import { CHUNKS_PER_SEARCH } from '../search/search.types.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import {
  MAX_CONVERSATION_TITLE_LENGTH,
  MAX_EXCHANGES,
  type ChatResponse,
  type ConversationCase,
  type ConversationListItem,
  type ConversationView,
  type ExchangeView,
  type Feedback,
} from './assistant.types.js';
import { conversationTitle, isAnswerVisible, visibleHistory } from './conversation-access.js';
import type { ChatDto } from './dto/chat.dto.js';
import { ChatConversation, type ChatExchange } from './schemas/chat-conversation.schema.js';

// The same answer for someone else's conversation as for a missing one.
const CONVERSATION_NOT_FOUND = 'Conversation introuvable';
const CONVERSATION_FULL = 'Cette conversation est trop longue. Commencez-en une nouvelle.';
const CASE_IS_FIXED = 'Le dossier d’une conversation ne change pas. Commencez une nouvelle conversation.';
const AI_UNAVAILABLE = 'L’assistant IA est indisponible pour le moment. Réessayez dans un instant.';

type StoredExchange = ChatExchange & { _id: Types.ObjectId };
type FoundCase = { _id: Types.ObjectId; reference: string; title: string };

/** A conversation read with `lean()`. `caseFilter` stays an id; its case is looked up separately. */
type StoredConversation = {
  _id: Types.ObjectId;
  title: string;
  caseFilter?: Types.ObjectId;
  updatedAt: Date;
};

/**
 * The RAG chat. Two rules on every route:
 * - a conversation belongs to its author: each query filters on `user`, so anyone else gets 404;
 * - access to cases is checked again each time: for the search (RetrievalService), for old answers
 *   shown on screen, and for old answers given back to the AI.
 */
@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    @InjectModel(ChatConversation.name) private readonly conversationModel: Model<ChatConversation>,
    @InjectModel(LegalDocument.name) private readonly documentModel: Model<LegalDocument>,
    @InjectModel(Case.name) private readonly caseModel: Model<Case>,
    private readonly caseAccess: CaseAccessService,
    private readonly retrieval: RetrievalService,
    private readonly ai: AiService,
    private readonly chunks: DocumentChunksService,
  ) {}

  /** Answers a question, in a new conversation or an existing one. Nothing is saved on failure. */
  async chat(actor: AuthUser, dto: ChatDto): Promise<ChatResponse> {
    if (dto.conversation && dto.case) throw new BadRequestException(CASE_IS_FIXED);
    const current = dto.conversation ? await this.findOwn(actor, dto.conversation) : null;
    if (current && current.exchanges.length >= MAX_EXCHANGES) {
      throw new BadRequestException(CONVERSATION_FULL);
    }

    const accessible = new Set(await this.caseAccess.getAccessibleCaseIds(actor));
    const history = visibleHistory(current?.exchanges ?? [], accessible);
    const caseId = current ? current.caseFilter?.toString() : dto.case;
    const { answered, pendingCount } = await this.answer(actor, dto.question, caseId, history);

    const exchange: StoredExchange = {
      _id: new Types.ObjectId(),
      question: dto.question,
      ...answered,
      askedAt: new Date(),
    };
    const saved = current
      ? await this.append(actor, current._id, exchange)
      : (
          await this.conversationModel.create({
            user: actor.id,
            title: conversationTitle(dto.question, MAX_CONVERSATION_TITLE_LENGTH),
            caseFilter: caseId,
            exchanges: [exchange],
          })
        ).toObject();

    const [conversation] = await this.toListItems([saved], accessible);
    const [view] = await this.toExchangeViews([exchange], accessible);
    return { conversation, exchange: view, pendingCount };
  }

  /** The user's conversations, last used first. */
  async list(
    actor: AuthUser,
    { page, limit }: { page: number; limit: number },
  ): Promise<Paginated<ConversationListItem>> {
    const filter = { user: actor.id };
    const [found, total, accessible] = await Promise.all([
      this.conversationModel
        .find(filter)
        .select('title caseFilter updatedAt')
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean<StoredConversation[]>(),
      this.conversationModel.countDocuments(filter),
      this.caseAccess.getAccessibleCaseIds(actor),
    ]);
    return { data: await this.toListItems(found, new Set(accessible)), total, page, limit };
  }

  async findOne(actor: AuthUser, id: string): Promise<ConversationView> {
    const found = await this.findOwn(actor, id);
    const accessible = new Set(await this.caseAccess.getAccessibleCaseIds(actor));
    const [item] = await this.toListItems([found], accessible);
    return { ...item, exchanges: await this.toExchangeViews(found.exchanges, accessible) };
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    const { deletedCount } = await this.conversationModel.deleteOne({ _id: id, user: actor.id });
    if (deletedCount === 0) throw new NotFoundException(CONVERSATION_NOT_FOUND);
  }

  /** "Utile" / "Pas utile" on one of the user's own answers; `null` takes it back. */
  async setFeedback(
    actor: AuthUser,
    id: string,
    exchangeId: string,
    feedback: Feedback | null,
  ): Promise<void> {
    const { matchedCount } = await this.conversationModel.updateOne(
      { _id: id, user: actor.id, 'exchanges._id': new Types.ObjectId(exchangeId) },
      feedback
        ? { $set: { 'exchanges.$.feedback': feedback } }
        : { $unset: { 'exchanges.$.feedback': 1 } },
      { timestamps: false }, // an opinion doesn't move the conversation to the top of the list
    );
    if (matchedCount === 0) throw new NotFoundException(CONVERSATION_NOT_FOUND);
  }

  /** Search → choose passages → answer. AI errors become French 429 / 503 messages. */
  private async answer(
    actor: AuthUser,
    question: string,
    caseId: string | undefined,
    history: ChatTurn[],
  ): Promise<{
    answered: Pick<ChatExchange, 'answer' | 'sources' | 'cases'>;
    pendingCount: number;
  }> {
    try {
      const searches = await Promise.all(
        searchQueries(question, history).map((query) =>
          this.retrieval.retrieve(actor, query, { caseId, limit: CHUNKS_PER_SEARCH }),
        ),
      );
      const { pendingCount } = searches[0];
      const documents = new Map(searches.flatMap((search) => [...search.documents]));
      const selected = selectPassages(
        searches.map((search) => search.chunks),
        MAX_SOURCES,
      ).flatMap((chunk) => {
        const found = documents.get(chunk.documentId);
        // A document without its case can't be checked again later: not used.
        return found?.case ? [{ ...chunk, found, caseId: found.case.id }] : [];
      });
      // Nothing to read: no reason to call the AI.
      if (selected.length === 0) {
        return { answered: { answer: notFoundAnswer(question), sources: [], cases: [] }, pendingCount };
      }

      // Same documents as the passages above, so the access check already covers them.
      const texts = await this.chunks.findTexts(
        neighbourPositions(selected).map(({ documentId, chunkIndex }) => ({
          document: new Types.ObjectId(documentId),
          chunkIndex,
        })),
      );
      const passages = addNeighbours(selected, texts, MAX_SOURCES_WITH_NEIGHBOURS);

      const { answer, cited } = await answerFromSources(
        this.ai,
        question,
        passages.map(({ documentId, chunkIndex, text, found }) => ({
          documentId,
          chunkIndex,
          text,
          title: found.document.title,
          caseReference: found.case?.reference,
          clientName: found.client?.displayName,
        })),
        history,
      );
      const sources = cited.map((promptNumber, index) => {
        const { documentId, chunkIndex, found } = passages[promptNumber - 1];
        return {
          number: index + 1,
          document: new Types.ObjectId(documentId),
          chunkIndex,
          title: found.document.title,
        };
      });
      const cases = [...new Set(passages.map((passage) => passage.caseId))].map(
        (id) => new Types.ObjectId(id),
      );
      return { answered: { answer, sources, cases }, pendingCount };
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // The reason only: never the question.
      this.logger.warn(`Assistant: no answer, ${error.message}`);
      throw toAiHttpException(error, AI_UNAVAILABLE);
    }
  }

  /** The filter repeats the checks: deleted or filled up while the AI was answering → 404. */
  private async append(
    actor: AuthUser,
    id: Types.ObjectId,
    exchange: StoredExchange,
  ): Promise<StoredConversation> {
    const updated = await this.conversationModel
      .findOneAndUpdate(
        { _id: id, user: actor.id, [`exchanges.${MAX_EXCHANGES - 1}`]: { $exists: false } },
        { $push: { exchanges: exchange } },
        { returnDocument: 'after' },
      )
      .select('title caseFilter updatedAt')
      .lean<StoredConversation>();
    if (!updated) throw new NotFoundException(CONVERSATION_NOT_FOUND);
    return updated;
  }

  private async findOwn(
    actor: AuthUser,
    id: string,
  ): Promise<StoredConversation & { exchanges: StoredExchange[] }> {
    const found = await this.conversationModel
      .findOne({ _id: id, user: actor.id })
      .lean<StoredConversation & { exchanges: StoredExchange[] }>();
    if (!found) throw new NotFoundException(CONVERSATION_NOT_FOUND);
    return found;
  }

  private async toListItems(
    conversations: StoredConversation[],
    accessible: ReadonlySet<string>,
  ): Promise<ConversationListItem[]> {
    const ids = conversations.flatMap(({ caseFilter }) =>
      caseFilter && accessible.has(caseFilter.toString()) ? [caseFilter] : [],
    );
    const cases = new Map<string, ConversationCase>();
    if (ids.length > 0) {
      const found = await this.caseModel
        .find({ _id: { $in: ids } })
        .select('reference title')
        .lean<FoundCase[]>();
      for (const { _id, reference, title } of found) {
        cases.set(_id.toString(), { id: _id.toString(), reference, title });
      }
    }
    return conversations.map(({ _id, title, caseFilter, updatedAt }) => {
      const kase = caseFilter ? (cases.get(caseFilter.toString()) ?? null) : null;
      return {
        id: _id.toString(),
        title,
        case: kase,
        caseLost: Boolean(caseFilter) && kase === null,
        updatedAt,
      };
    });
  }

  /**
   * Exchanges as shown to the user. Answers built on a case they lost are hidden; for the others,
   * sources are looked up again (current title, passage, still there or deleted).
   */
  private async toExchangeViews(
    exchanges: StoredExchange[],
    accessible: ReadonlySet<string>,
  ): Promise<ExchangeView[]> {
    const cited = exchanges
      .filter((exchange) => isAnswerVisible(exchange, accessible))
      .flatMap((exchange) => exchange.sources);
    const [documents, texts] = await Promise.all([
      this.findSourceDocuments(cited.map((source) => source.document), accessible),
      this.chunks.findTexts(cited),
    ]);

    return exchanges.map((exchange) => {
      const visible = isAnswerVisible(exchange, accessible);
      return {
        id: exchange._id.toString(),
        question: exchange.question,
        answer: visible ? exchange.answer : null,
        hidden: !visible,
        feedback: exchange.feedback ?? null,
        askedAt: exchange.askedAt,
        sources: !visible
          ? []
          : exchange.sources.map((source) => {
              const documentId = source.document.toString();
              const found = documents.get(documentId);
              return {
                number: source.number,
                documentId,
                title: found?.title ?? source.title,
                case: found?.case ?? null,
                chunkIndex: source.chunkIndex,
                excerpt: found ? (texts.get(`${documentId}#${source.chunkIndex}`) ?? null) : null,
                deleted: !found,
              };
            }),
      };
    });
  }

  private async findSourceDocuments(
    ids: Types.ObjectId[],
    accessible: ReadonlySet<string>,
  ): Promise<Map<string, { title: string; case: { id: string; reference: string } | null }>> {
    if (ids.length === 0) return new Map();
    const found = await this.documentModel
      .find({ _id: { $in: ids }, case: { $in: [...accessible] } })
      .select('title case')
      .populate<{ case: FoundCase | null }>('case', 'reference title')
      .lean<{ _id: Types.ObjectId; title: string; case: FoundCase | null }[]>();
    return new Map(
      found.map((doc) => [
        doc._id.toString(),
        {
          title: doc.title,
          case: doc.case ? { id: doc.case._id.toString(), reference: doc.case.reference } : null,
        },
      ]),
    );
  }
}
