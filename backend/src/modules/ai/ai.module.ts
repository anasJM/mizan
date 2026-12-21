import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LegalDocument, LegalDocumentSchema } from '../documents/schemas/legal-document.schema.js';
import { AiService } from './ai.service.js';
import { DocumentAnalysisWorker } from './document-analysis.worker.js';
import { DocumentChunk, DocumentChunkSchema } from './schemas/document-chunk.schema.js';

/**
 * Every model call goes through AiService (LangChain.js + NVIDIA API catalog).
 * DocumentAnalysisWorker runs pipeline 1 in the background (started by main.ts).
 * Exported so feature modules that import AiModule can inject them.
 */
@Module({
  // Registers the LegalDocument model here too (like AccessModule with Case), so AiModule doesn't
  // import DocumentsModule: DocumentsModule imports AiModule, and there is no circular import.
  // DocumentChunk: the semantic-search chunks, written by the worker (Day 7).
  imports: [
    MongooseModule.forFeature([
      { name: LegalDocument.name, schema: LegalDocumentSchema },
      { name: DocumentChunk.name, schema: DocumentChunkSchema },
    ]),
  ],
  providers: [AiService, DocumentAnalysisWorker],
  exports: [AiService, DocumentAnalysisWorker],
})
export class AiModule {}
