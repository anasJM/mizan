import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LegalDocument, LegalDocumentSchema } from '../documents/schemas/legal-document.schema.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AiService } from './ai.service.js';
import { DocumentAnalysisWorker } from './document-analysis.worker.js';
import { DocumentChunksService } from './document-chunks.service.js';
import { DocumentChunk, DocumentChunkSchema } from './schemas/document-chunk.schema.js';

/**
 * Every model call goes through AiService (LangChain.js; NVIDIA for the LLM, NVIDIA or Jina for embeddings).
 * DocumentAnalysisWorker runs pipeline 1 and the search indexing in the background (started by
 * main.ts); DocumentChunksService owns the semantic-search chunks.
 * Exported so feature modules that import AiModule can inject them.
 */
@Module({
  // Registers the LegalDocument model here too (like AccessModule with Case), so AiModule doesn't
  // import DocumentsModule: DocumentsModule imports AiModule, and there is no circular import.
  // DocumentChunk: the semantic-search chunks, written by the worker (Day 7).
  imports: [
    NotificationsModule, // NotificationsService: "analysis done / failed" for the uploader
    MongooseModule.forFeature([
      { name: LegalDocument.name, schema: LegalDocumentSchema },
      { name: DocumentChunk.name, schema: DocumentChunkSchema },
    ]),
  ],
  providers: [AiService, DocumentAnalysisWorker, DocumentChunksService],
  exports: [AiService, DocumentAnalysisWorker, DocumentChunksService],
})
export class AiModule {}
