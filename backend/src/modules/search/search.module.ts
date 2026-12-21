import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { AiModule } from '../ai/ai.module.js';
import { LegalDocument, LegalDocumentSchema } from '../documents/schemas/legal-document.schema.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

/**
 * Semantic search (`POST /search/semantic`). Reads `documents` and `documentchunks`; the chunks are
 * written by the AI worker (AiModule). Day 8's assistant reuses the same retrieval.
 */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: LegalDocument.name, schema: LegalDocumentSchema }]),
    AccessModule, // CaseAccessService: the cases the user can search
    AiModule, // AiService (question embedding), DocumentChunksService (vector search)
  ],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
