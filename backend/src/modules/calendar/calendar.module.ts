import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { CasesModule } from '../cases/cases.module.js';
import { DocumentsModule } from '../documents/documents.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UsersModule } from '../users/users.module.js';
import { CaseEventsController } from './case-events.controller.js';
import { EventsController } from './events.controller.js';
import { EventPolicy } from './events.policy.js';
import { EventsService } from './events.service.js';
import { CalendarEvent, CalendarEventSchema } from './schemas/calendar-event.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: CalendarEvent.name, schema: CalendarEventSchema }]),
    AccessModule, // CaseAccessService: which cases (so events) the user can see
    ActivityModule, // ActivityService: case events on the client timeline
    CasesModule, // CaseDeadlinesService: case deadlines, shown read-only
    DocumentsModule, // DocumentsService: the document an event was created from
    NotificationsModule, // NotificationsService: an event moved or deleted drops its reminders
    UsersModule, // UsersService: participants must exist and be active
  ],
  controllers: [EventsController, CaseEventsController],
  providers: [EventsService, EventPolicy],
  exports: [EventsService], // read by the dashboard
})
export class CalendarModule {}
