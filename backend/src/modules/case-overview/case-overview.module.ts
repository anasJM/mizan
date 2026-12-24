import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { CaseOverviewController } from './case-overview.controller.js';
import { CaseOverviewService } from './case-overview.service.js';

/** The header and "Aperçu" of a case page. No model of its own: it reads through the other features. */
@Module({
  imports: [AccessModule, ActivityModule, CalendarModule, DocumentsModule],
  controllers: [CaseOverviewController],
  providers: [CaseOverviewService],
})
export class CaseOverviewModule {}
