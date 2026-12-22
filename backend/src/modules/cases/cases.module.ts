import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { ClientsModule } from '../clients/clients.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UsersModule } from '../users/users.module.js';
import { CaseDeadlinesController } from './case-deadlines.controller.js';
import { CaseDeadlinesService } from './case-deadlines.service.js';
import { CasesController } from './cases.controller.js';
import { CasePolicy } from './cases.policy.js';
import { CasesService } from './cases.service.js';
import { Case, CaseSchema } from './schemas/case.schema.js';
import { Counter, CounterSchema } from './schemas/counter.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Case.name, schema: CaseSchema },
      { name: Counter.name, schema: CounterSchema },
    ]),
    AccessModule, // CaseAccessService: which cases the user can see
    ActivityModule, // ActivityService: client timeline entries
    ClientsModule, // ClientsService: the case's client must exist and be active
    NotificationsModule, // NotificationsService: a deadline done, moved or deleted drops its reminders
    UsersModule, // UsersService: assignees must exist, have the right role and be active
  ],
  controllers: [CasesController, CaseDeadlinesController],
  providers: [CasesService, CaseDeadlinesService, CasePolicy],
  exports: [CasesService, CaseDeadlinesService], // CaseDeadlinesService: read by the calendar
})
export class CasesModule {}
