import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { CasesModule } from '../cases/cases.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardPolicy } from './dashboard.policy.js';
import { DashboardService } from './dashboard.service.js';

/** No model of its own: it reads through the services of the features it shows. */
@Module({
  imports: [AccessModule, ActivityModule, CalendarModule, CasesModule, DocumentsModule],
  controllers: [DashboardController],
  providers: [DashboardService, DashboardPolicy],
})
export class DashboardModule {}
