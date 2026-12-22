import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { AiModule } from '../ai/ai.module.js';
import { Case, CaseSchema } from '../cases/schemas/case.schema.js';
import { LegalDocument, LegalDocumentSchema } from '../documents/schemas/legal-document.schema.js';
import { SearchModule } from '../search/search.module.js';
import { AssistantController } from './assistant.controller.js';
import { AssistantService } from './assistant.service.js';
import { ChatConversation, ChatConversationSchema } from './schemas/chat-conversation.schema.js';

/** "Assistant IA": the RAG chat over the user's documents, with saved private conversations. */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ChatConversation.name, schema: ChatConversationSchema },
      { name: LegalDocument.name, schema: LegalDocumentSchema },
      { name: Case.name, schema: CaseSchema },
    ]),
    AccessModule, // CaseAccessService: which old answers can still be shown
    SearchModule, // RetrievalService: access-checked search
    AiModule, // AiService (the answer), DocumentChunksService (the passages behind the sources)
  ],
  controllers: [AssistantController],
  providers: [AssistantService],
})
export class AssistantModule {}
