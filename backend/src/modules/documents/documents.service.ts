import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AuthorizationService } from '@nestjs/authorization';
import { Types, type Model, type PopulateOptions, type QueryFilter } from 'mongoose';
import { looseWordPattern } from '../../common/utils/mongo.js';
import {
  inOrderOf,
  parseSort,
  sortedPageIds,
  type Sort,
  type SortRule,
} from '../../common/utils/sorting.js';
import { CaseAccessService } from '../access/case-access.service.js';
import { toAiHttpException } from '../ai/ai-http-error.js';
import { AiError, AiService } from '../ai/ai.service.js';
import { translateSummary } from '../ai/chains/french-summary.chain.js';
import { DocumentAnalysisWorker } from '../ai/document-analysis.worker.js';
import { DocumentChunksService } from '../ai/document-chunks.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { CasePolicy } from '../cases/cases.policy.js';
import { CASE_ARCHIVED } from '../cases/cases.service.js';
import type { CaseAssignment, CaseStatus } from '../cases/cases.types.js';
import { startOfDay } from '../cases/deadline-dates.js';
import type { CaseDocument } from '../cases/schemas/case.schema.js';
import { clientDisplayName } from '../clients/client-name.js';
import type { ClientType } from '../clients/clients.types.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { StorageService } from '../storage/storage.service.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import {
  MAX_TITLE_LENGTH,
  type CaseDocumentAnalysis,
  type DocumentAnalysis,
  type DocumentFileType,
  type DocumentListItem,
  type DocumentText,
  type DocumentView,
  type FrenchSummary,
  type PendingDocuments,
} from './documents.types.js';
import {
  DOCUMENT_SORTS,
  type DocumentSort,
  type ListDocumentsQueryDto,
} from './dto/list-documents-query.dto.js';
import type { UpdateDocumentDto } from './dto/update-document.dto.js';
import type { UploadDocumentDto } from './dto/upload-document.dto.js';
import { docxToHtml } from './docx-preview.js';
import { locatePassage } from './passage-location.js';
import { LegalDocument, type LegalDocumentDocument } from './schemas/legal-document.schema.js';
import { extractText, TextExtractionError } from './text-extraction.js';

export const DOCUMENT_NOT_FOUND = 'Document introuvable';
const NO_FILE = 'Choisissez un fichier PDF ou DOCX à téléverser';
const BAD_FILE_TYPE = 'Seuls les fichiers PDF et DOCX sont acceptés';
const UNREADABLE = 'Fichier illisible ou endommagé : vérifiez-le, puis réessayez';
const PASSWORD_PROTECTED = 'Ce PDF est protégé par un mot de passe : retirez la protection, puis réessayez';
const NO_TEXT = 'Aucun texte lisible (PDF scanné ?) : l’OCR n’est pas pris en charge';
const STORAGE_FAILED = 'Le fichier n’a pas pu être enregistré. Réessayez dans un instant.';
const NOT_REANALYZABLE = 'Ce document ne peut pas être réanalysé';
const PREVIEW_IS_DOCX = 'Seuls les documents Word ont besoin de cet aperçu';
const PREVIEW_FAILED = 'L’aperçu est indisponible pour le moment. Réessayez dans un instant.';
const NO_FRENCH_SUMMARY = 'Ce document n’a pas de résumé à traduire en français';
const TRANSLATION_UNAVAILABLE = 'La traduction IA est indisponible pour le moment. Réessayez dans un instant.';

const MIME_TYPES: Record<DocumentFileType, string> = {
  PDF: 'application/pdf',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

/** Fields searched by `?q=`: every word typed must appear in one of them. */
const SEARCH_FIELDS = ['title', 'tags', 'extractedText'] as const;
const MAX_SEARCH_WORDS = 5;
const SORT_RULES: Record<DocumentSort, SortRule> = {
  title: { keys: (direction) => ({ title: direction }) },
  createdAt: { keys: (direction) => ({ createdAt: direction }) },
};
/** The most documents of one case read for its recommendations. */
const MAX_CASE_ANALYSES = 200;

/** The part of multer's file object we use (memory storage). */
export type UploadedFileData = { originalname: string; size: number; buffer: Buffer };

type PopulatedPaths = {
  case: { _id: Types.ObjectId; reference: string; title: string; status: CaseStatus } | null;
  client: {
    _id: Types.ObjectId;
    type: ClientType;
    firstName?: string;
    lastName?: string;
    companyName?: string;
  } | null;
  uploadedBy: { _id: Types.ObjectId; name: string } | null;
};
type PopulatedDocument = Omit<LegalDocumentDocument, keyof PopulatedPaths> & PopulatedPaths;

// Case reference, client name and uploader name, in one query each.
const POPULATE: PopulateOptions[] = [
  { path: 'case', select: 'reference title status' },
  { path: 'client', select: 'type firstName lastName companyName' },
  { path: 'uploadedBy', select: 'name' },
];

/**
 * Documents of cases. Every read and write starts from the case's access rule
 * (CaseAccessService): a document of a case the user can't see answers 404, like a missing one.
 * Rights come from CasePolicy on the case: manageDocuments (upload, edit), deleteDocuments.
 */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @InjectModel(LegalDocument.name) private readonly documentModel: Model<LegalDocument>,
    private readonly caseAccess: CaseAccessService,
    private readonly activityService: ActivityService,
    private readonly storage: StorageService,
    private readonly authorization: AuthorizationService,
    private readonly analysisWorker: DocumentAnalysisWorker,
    private readonly chunks: DocumentChunksService,
    private readonly ai: AiService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Checks the file and the case, extracts the text, stores the file privately on Cloudinary,
   * then saves the record. A readable file without text (scan) is kept as FAILED.
   */
  async upload(
    actor: AuthUser,
    dto: UploadDocumentDto,
    file: UploadedFileData | undefined,
  ): Promise<DocumentView> {
    if (!file) throw new BadRequestException(NO_FILE);
    const fileType = detectFileType(file);
    if (!fileType) throw new BadRequestException(BAD_FILE_TYPE);

    const kase = await this.caseAccess.findAccessible(actor, dto.case); // 404 first
    await this.authorization.authorize(CasePolicy, 'manageDocuments', actor, assignmentOf(kase)); // then 403
    if (kase.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);

    let text: string;
    try {
      text = await extractText(file.buffer, fileType);
    } catch (error) {
      if (!(error instanceof TextExtractionError)) throw error;
      throw new BadRequestException(error.reason === 'PASSWORD' ? PASSWORD_PROTECTED : UNREADABLE);
    }

    const id = new Types.ObjectId();
    const storageId = `${this.storage.folder}/documents/${id.toString()}.${fileType.toLowerCase()}`;
    try {
      await this.storage.upload(file.buffer, storageId);
    } catch (error) {
      this.logger.error(
        `Cloudinary upload failed for ${storageId}`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException(STORAGE_FAILED);
    }

    const originalName = baseName(file.originalname);
    const title = dto.title ?? titleFromFileName(originalName);
    try {
      await this.documentModel.create({
        _id: id,
        title,
        originalName,
        fileType,
        mimeType: MIME_TYPES[fileType],
        size: file.size,
        storageId,
        case: kase._id,
        client: kase.client,
        uploadedBy: actor.id,
        tags: dto.tags ?? [],
        category: dto.category,
        // Day 6's AI pipeline picks up UPLOADED documents; a scan has nothing to analyse.
        processingStatus: text ? 'UPLOADED' : 'FAILED',
        ...(!text && { processingError: NO_TEXT }),
        extractedText: text,
        textLength: text.length,
      });
    } catch (error) {
      await this.storage.remove(storageId); // no orphan file
      throw error;
    }

    await this.activityService.log({
      entityType: 'DOCUMENT',
      entityId: id.toString(),
      clientId: kase.client.toString(),
      caseId: kase._id.toString(),
      action: 'DOCUMENT_ADDED',
      userId: actor.id,
      details: { label: title },
    });
    // The AI analysis starts now in the background; the page polls the status.
    if (text) this.analysisWorker.kick();
    return this.findOne(actor, id.toString());
  }

  /** Only documents of the cases the user can see; the request's filters narrow that, never widen it. */
  async list(
    actor: AuthUser,
    { page, limit, q, sort, case: caseId, category, status, tag, analyzedFrom }: ListDocumentsQueryDto,
  ): Promise<Paginated<DocumentListItem>> {
    const caseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    const conditions: QueryFilter<LegalDocument>[] = [{ case: { $in: caseIds } }];
    if (caseId) conditions.push({ case: new Types.ObjectId(caseId) });
    if (category) conditions.push({ category });
    if (status) conditions.push({ processingStatus: status });
    if (tag) conditions.push({ tags: tag });
    if (analyzedFrom) conditions.push({ analyzedAt: { $gte: startOfDay(analyzedFrom) } });

    // Substring match (an Arabic word with its article, a plural…), accents ignored.
    const words = (q ?? '').split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_WORDS);
    for (const word of words) {
      const pattern = looseWordPattern(word);
      conditions.push({
        $or: SEARCH_FIELDS.map((field) => ({ [field]: { $regex: pattern, $options: 'i' } })),
      });
    }

    const filter: QueryFilter<LegalDocument> = { $and: conditions };
    const [documents, total] = await Promise.all([
      sort
        ? this.sortedPage(filter, sort, page, limit)
        : this.documentModel
            .find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate<PopulatedPaths>(POPULATE),
      this.documentModel.countDocuments(filter),
    ]);
    return { data: documents.map(toListItem), total, page, limit };
  }

  /** `filter` already holds the access rule, so these are only documents the user can see. */
  private async sortedPage(
    filter: QueryFilter<LegalDocument>,
    sort: Sort<DocumentSort>,
    page: number,
    limit: number,
  ) {
    const { field, direction } = parseSort(sort, DOCUMENT_SORTS);
    const ids = await sortedPageIds(this.documentModel, filter, SORT_RULES[field], { direction, page, limit });
    const documents = await this.documentModel.find({ _id: { $in: ids } }).populate<PopulatedPaths>(POPULATE);
    return inOrderOf(ids, documents);
  }

  /** Documents of the user's cases analysed from `from` (included) to `to` (excluded). */
  async countAnalyzed(actor: AuthUser, { from, to }: { from: Date; to: Date }): Promise<number> {
    const caseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    return this.documentModel.countDocuments({
      case: { $in: caseIds },
      processingStatus: 'READY',
      analyzedAt: { $gte: from, $lt: to },
    });
  }

  /** Documents of the user's cases waiting for the AI or being read, oldest first (the queue's order). */
  async pendingAnalysis(actor: AuthUser, limit: number): Promise<PendingDocuments> {
    const caseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    const filter: QueryFilter<LegalDocument> = {
      case: { $in: caseIds },
      processingStatus: { $in: ['UPLOADED', 'PROCESSING'] },
    };
    const [documents, total] = await Promise.all([
      this.documentModel
        .find(filter)
        .sort({ createdAt: 1, _id: 1 })
        .limit(limit)
        .populate<PopulatedPaths>(POPULATE),
      this.documentModel.countDocuments(filter),
    ]);
    return { items: documents.map(toListItem), total };
  }

  /**
   * One case's documents for its AI recommendations, newest first: the analysis of each, or null
   * while there is none. 404 when the case isn't the user's.
   */
  async listAnalyses(actor: AuthUser, caseId: string): Promise<CaseDocumentAnalysis[]> {
    const kase = await this.caseAccess.findAccessible(actor, caseId);
    const documents = await this.documentModel
      .find({ case: kase._id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(MAX_CASE_ANALYSES);
    return documents.map((found) => ({
      id: found._id.toString(),
      title: found.title,
      ...(found.category && { category: found.category }),
      analysis: toAnalysis(found),
    }));
  }

  /** 404 when the document doesn't exist or its case isn't the user's. */
  async findOne(actor: AuthUser, id: string): Promise<DocumentView> {
    const { kase } = await this.accessibleDocument(actor, id);
    const found = await this.documentModel.findById(id).populate<PopulatedPaths>(POPULATE);
    if (!found) throw new NotFoundException(DOCUMENT_NOT_FOUND);

    const assignment = assignmentOf(kase);
    const [edit, remove] = await Promise.all([
      this.authorization.can(CasePolicy, 'manageDocuments', actor, assignment),
      this.authorization.can(CasePolicy, 'deleteDocuments', actor, assignment),
    ]);
    return {
      ...toListItem(found),
      textLength: found.textLength,
      analysis: toAnalysis(found),
      // Indexed with another model = not searchable: it is waiting to be indexed again.
      searchIndex: found.indexedAt && found.indexModel === this.ai.embeddingId
        ? {
            indexedAt: found.indexedAt,
            chunkCount: found.chunkCount ?? 0,
            truncated: found.indexTruncated ?? false,
          }
        : null,
      permissions: { edit, delete: remove, reanalyze: edit && canReanalyze(found) },
    };
  }

  /**
   * "Relancer l'analyse": only after a FAILED analysis of a document that has text (a READY one is
   * never redone: free AI quota). Same checks as editing: 404, then 403, then 400 if archived.
   */
  async reanalyze(actor: AuthUser, id: string): Promise<DocumentView> {
    const { kase } = await this.writableDocument(actor, id, 'manageDocuments');
    // Conditional: a double click, or a status that changed meanwhile, matches nothing.
    const { matchedCount } = await this.documentModel.updateOne(
      { _id: id, case: kase._id, processingStatus: 'FAILED', textLength: { $gt: 0 } },
      { $set: { processingStatus: 'UPLOADED', processingAttempts: 0 }, $unset: { processingError: 1 } },
    );
    if (matchedCount === 0) throw new BadRequestException(NOT_REANALYZABLE);
    this.analysisWorker.kick();
    return this.findOne(actor, id);
  }

  /** Title, category (`null` clears it) and tags. Not logged in the client history. */
  async update(actor: AuthUser, id: string, dto: UpdateDocumentDto): Promise<DocumentView> {
    const { doc, kase } = await this.writableDocument(actor, id, 'manageDocuments');

    const $set: { title?: string; category?: string; tags?: string[] } = {};
    const $unset: { category?: 1 } = {};
    if (dto.title !== undefined && dto.title !== doc.title) $set.title = dto.title;
    if (dto.category !== undefined && dto.category !== (doc.category ?? null)) {
      if (dto.category === null) $unset.category = 1;
      else $set.category = dto.category;
    }
    if (dto.tags !== undefined && !sameTags(dto.tags, doc.tags)) $set.tags = dto.tags;

    if (Object.keys($set).length > 0 || Object.keys($unset).length > 0) {
      await this.documentModel.updateOne(
        { _id: id, case: kase._id },
        {
          ...(Object.keys($set).length > 0 && { $set }),
          ...(Object.keys($unset).length > 0 && { $unset }),
        },
        { runValidators: true },
      );
    }
    if ($set.title) await this.notifications.updateDetails(id, { title: $set.title });
    return this.findOne(actor, id); // 404 if it was deleted meanwhile
  }

  /** A link to the private file, valid 5 minutes; `download` asks the browser to save it. */
  async fileLink(actor: AuthUser, id: string, download: boolean): Promise<{ url: string }> {
    const { doc } = await this.accessibleDocument(actor, id);
    return { url: this.storage.signedUrl(doc.storageId, download) };
  }

  /** All the extracted text; `passage`: where that passage of the search is in it. */
  async readText(actor: AuthUser, id: string, passage?: number): Promise<DocumentText> {
    const { doc } = await this.accessibleDocument(actor, id);
    const [found, passages] = await Promise.all([
      this.documentModel.findById(doc._id).select('+extractedText').lean(),
      passage === undefined ? [] : this.chunks.textsUpTo(doc._id, passage),
    ]);
    if (!found) throw new NotFoundException(DOCUMENT_NOT_FOUND); // deleted meanwhile
    const text = found.extractedText ?? '';
    return { text, passage: locatePassage(text, passages) };
  }

  /** A DOCX as HTML, to show in a sandboxed frame (see `docxToHtml`). Browsers show PDFs themselves. */
  async docxPreview(actor: AuthUser, id: string): Promise<{ html: string }> {
    const { doc } = await this.accessibleDocument(actor, id);
    if (doc.fileType !== 'DOCX') throw new BadRequestException(PREVIEW_IS_DOCX);
    try {
      return { html: await docxToHtml(await this.storage.download(doc.storageId)) };
    } catch (error) {
      this.logger.warn(`No preview for ${id}: ${error instanceof Error ? error.message : 'unknown error'}`);
      throw new ServiceUnavailableException(PREVIEW_FAILED);
    }
  }

  /**
   * "Résumé en français" of a document in another language: translated once, then kept. Everyone who
   * can read the document may ask for it, on an archived case too: it changes nothing in the case.
   */
  async frenchSummary(actor: AuthUser, id: string): Promise<FrenchSummary> {
    const { doc } = await this.accessibleDocument(actor, id);
    const analysis = toAnalysis(doc);
    if (!analysis || analysis.language === 'fr') throw new BadRequestException(NO_FRENCH_SUMMARY);
    if (analysis.french) return analysis.french;
    try {
      const french = await translateSummary(this.ai, analysis);
      await this.documentModel.updateOne({ _id: id }, { $set: { frenchSummary: french } }, { timestamps: false });
      return french;
    } catch (error) {
      if (!(error instanceof AiError)) throw error;
      // The reason only: never the summary.
      this.logger.warn(`Document ${id}: no French summary, ${error.message}`);
      throw toAiHttpException(error, TRANSLATION_UNAVAILABLE);
    }
  }

  /** Removed for good: the record, then the file. Admin or an assigned lawyer. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    const { doc, kase } = await this.writableDocument(actor, id, 'deleteDocuments');

    const { deletedCount } = await this.documentModel.deleteOne({ _id: id });
    if (deletedCount === 0) throw new NotFoundException(DOCUMENT_NOT_FOUND); // deleted meanwhile
    await this.notifications.removeFor(id);
    // The record goes first: a file left behind is only wasted space, a record without its file is a broken page.
    await this.storage.remove(doc.storageId);
    // Then its search chunks. Best effort like the file: a leftover chunk never shows, because
    // search results are looked up in `documents` (and the worker removes chunks it wrote for a
    // document deleted during its run).
    try {
      await this.chunks.removeForDocument(doc._id);
    } catch (error) {
      this.logger.warn(
        `Chunks of deleted document ${id} not removed: ${error instanceof Error ? error.name : 'unknown error'}`,
      );
    }

    await this.activityService.log({
      entityType: 'DOCUMENT',
      entityId: id,
      clientId: kase.client.toString(),
      caseId: kase._id.toString(),
      action: 'DELETED',
      userId: actor.id,
      details: { label: doc.title },
    });
  }

  /** The document and its case, or 404 (missing, or its case isn't the user's). */
  private async accessibleDocument(
    actor: AuthUser,
    id: string,
  ): Promise<{ doc: LegalDocumentDocument; kase: CaseDocument }> {
    const doc = await this.documentModel.findById(id);
    if (!doc) throw new NotFoundException(DOCUMENT_NOT_FOUND);
    try {
      const kase = await this.caseAccess.findAccessible(actor, doc.case.toString());
      return { doc, kase };
    } catch (error) {
      // Same answer as a missing document: nobody learns which documents exist.
      if (error instanceof NotFoundException) throw new NotFoundException(DOCUMENT_NOT_FOUND);
      throw error;
    }
  }

  /** 404, then 403 without the right on the case, then 400 if the case is archived. */
  private async writableDocument(
    actor: AuthUser,
    id: string,
    ability: 'manageDocuments' | 'deleteDocuments',
  ): Promise<{ doc: LegalDocumentDocument; kase: CaseDocument }> {
    const found = await this.accessibleDocument(actor, id);
    await this.authorization.authorize(CasePolicy, ability, actor, assignmentOf(found.kase));
    if (found.kase.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);
    return found;
  }
}

/**
 * PDF or DOCX, from the extension AND the first bytes (a renamed file is refused).
 * A DOCX is a zip: a zip that isn't a Word file passes here and fails at text extraction.
 */
function detectFileType(file: UploadedFileData): DocumentFileType | null {
  const extension = file.originalname.toLowerCase().split('.').pop();
  const head = file.buffer.subarray(0, 1024);
  if (extension === 'pdf' && head.includes('%PDF-')) return 'PDF';
  if (
    extension === 'docx' &&
    head[0] === 0x50 && // P
    head[1] === 0x4b && // K
    head[2] === 0x03 &&
    head[3] === 0x04
  ) {
    return 'DOCX';
  }
  return null;
}

/** Some browsers send a path; keep the name only. */
function baseName(name: string): string {
  return (name.split(/[\\/]/).pop() ?? name).slice(0, 255);
}

/** "convocation_audience-2027.pdf" → "convocation audience-2027". */
function titleFromFileName(name: string): string {
  const title = name
    .replace(/\.[^.]+$/, '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TITLE_LENGTH);
  return title || 'Document sans titre';
}

function sameTags(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((tag, index) => tag === b[index]);
}

function assignmentOf(kase: CaseDocument): CaseAssignment {
  return {
    assignedLawyers: kase.assignedLawyers.map((userId) => userId.toString()),
    assignedAssistants: kase.assignedAssistants.map((userId) => userId.toString()),
  };
}

/** A failed analysis can be run again, unless the file had no text (a scan: nothing to analyse). */
function canReanalyze(found: PopulatedDocument): boolean {
  return found.processingStatus === 'FAILED' && found.textLength > 0;
}

/** The AI fields of a READY document, or null. */
function toAnalysis(found: LegalDocumentDocument | PopulatedDocument): DocumentAnalysis | null {
  if (
    found.processingStatus !== 'READY' ||
    !found.summary ||
    !found.language ||
    !found.aiCategory ||
    !found.analyzedAt
  ) {
    return null;
  }
  return {
    language: found.language,
    category: found.aiCategory,
    categoryConfidence: found.categoryConfidence ?? 0,
    summary: found.summary,
    keyPoints: found.keyPoints,
    french: found.frenchSummary
      ? { summary: found.frenchSummary.summary, keyPoints: found.frenchSummary.keyPoints }
      : null,
    extractedDates: found.extractedDates.map(({ date, time, label, suggestedEventType }) => ({
      date,
      ...(time && { time }),
      label,
      suggestedEventType,
    })),
    truncated: found.analysisTruncated ?? false,
    analyzedAt: found.analyzedAt,
  };
}

function toListItem(found: PopulatedDocument): DocumentListItem {
  return {
    id: found._id.toString(),
    title: found.title,
    originalName: found.originalName,
    fileType: found.fileType,
    size: found.size,
    ...(found.category && { category: found.category }),
    tags: found.tags,
    processingStatus: found.processingStatus,
    ...(found.processingError && { processingError: found.processingError }),
    case: found.case
      ? {
          id: found.case._id.toString(),
          reference: found.case.reference,
          title: found.case.title,
          status: found.case.status,
        }
      : null,
    client: found.client
      ? { id: found.client._id.toString(), displayName: clientDisplayName(found.client) }
      : null,
    uploadedBy: found.uploadedBy
      ? { id: found.uploadedBy._id.toString(), name: found.uploadedBy.name }
      : null,
    createdAt: found.createdAt,
    updatedAt: found.updatedAt,
  };
}
