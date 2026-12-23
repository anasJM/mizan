import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { CasesModule } from '../cases/cases.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { RecommendationsController } from './recommendations.controller.js';
import { RecommendationsService } from './recommendations.service.js';

/** "Analyse IA" of a case. No model of its own: it reads through the other features' services. */
@Module({
  imports: [AiModule, CalendarModule, CasesModule, DocumentsModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
})
export class RecommendationsModule {}
