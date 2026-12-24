import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { userTracker } from '../../common/utils/user-tracker.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { DocumentsService, type UploadedFileData } from './documents.service.js';
import {
  MAX_UPLOAD_BYTES,
  type DocumentListItem,
  type DocumentText,
  type DocumentView,
  type FrenchSummary,
} from './documents.types.js';
import {
  DocumentTextQueryDto,
  FileLinkQueryDto,
  ListDocumentsQueryDto,
} from './dto/list-documents-query.dto.js';
import { UpdateDocumentDto } from './dto/update-document.dto.js';
import { UploadDocumentDto } from './dto/upload-document.dto.js';

// Every route: any signed-in user reaches the service, which answers 404 when the document's
// case isn't theirs, then checks CasePolicy (manageDocuments / deleteDocuments) on that case: 403.
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  /**
   * Multipart upload. FileInterceptor runs multer (after the guards, so a signed-out request is
   * refused before any file is read): one file kept in memory, 10 MB max (413 above).
   * `defParamCharset: 'utf8'` keeps French and Arabic file names intact (multer's default is latin1).
   */
  @Post()
  @Can.Anyone()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20 },
      defParamCharset: 'utf8',
    }),
  )
  upload(
    @CurrentUser() actor: AuthUser,
    @UploadedFile() file: UploadedFileData | undefined,
    @Body() dto: UploadDocumentDto,
  ): Promise<DocumentView> {
    return this.documentsService.upload(actor, dto, file);
  }

  @Get()
  @Can.Anyone()
  list(
    @CurrentUser() actor: AuthUser,
    @Query() query: ListDocumentsQueryDto,
  ): Promise<Paginated<DocumentListItem>> {
    return this.documentsService.list(actor, query);
  }

  @Get(':id')
  @Can.Anyone()
  findOne(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<DocumentView> {
    return this.documentsService.findOne(actor, id);
  }

  /** `{ url }`: a signed link to the private file, valid 5 minutes. */
  @Get(':id/file')
  @Can.Anyone()
  fileLink(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: FileLinkQueryDto,
  ): Promise<{ url: string }> {
    return this.documentsService.fileLink(actor, id, query.download);
  }

  /** `{ text, passage }`: all the extracted text, and where `?passage=` is in it. */
  @Get(':id/text')
  @Can.Anyone()
  readText(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: DocumentTextQueryDto,
  ): Promise<DocumentText> {
    return this.documentsService.readText(actor, id, query.passage);
  }

  /** `{ html }` of a DOCX, converted at each request: 30 per minute per user. Untrusted content. */
  @Get(':id/preview')
  @Can.Anyone()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000, getTracker: userTracker } })
  docxPreview(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<{ html: string }> {
    return this.documentsService.docxPreview(actor, id);
  }

  /** "Résumé en français": one AI call the first time, then the stored text. 10 per minute per user. */
  @Post(':id/french-summary')
  @Can.Anyone()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: userTracker } })
  @HttpCode(200)
  frenchSummary(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<FrenchSummary> {
    return this.documentsService.frenchSummary(actor, id);
  }

  @Patch(':id')
  @Can.Anyone()
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateDocumentDto,
  ): Promise<DocumentView> {
    return this.documentsService.update(actor, id, dto);
  }

  /**
   * "Relancer l'analyse" after a FAILED AI analysis: back in the queue, the worker starts at once.
   * 10 per minute per user (the key is the user id: behind the Vercel rewrite the IP changes).
   */
  @Post(':id/analyze')
  @Can.Anyone()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: userTracker } })
  @HttpCode(200)
  reanalyze(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<DocumentView> {
    return this.documentsService.reanalyze(actor, id);
  }

  // Documents can be deleted (a wrong upload); clients and cases are only archived.
  @Delete(':id')
  @Can.Anyone()
  @HttpCode(204)
  remove(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.documentsService.remove(actor, id);
  }
}
