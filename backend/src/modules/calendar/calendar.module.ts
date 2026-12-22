import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { CasesModule } from '../cases/cases.module.js';
import { UsersModule } from '../users/users.module.js';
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
    UsersModule, // UsersService: participants must exist and be active
  ],
  controllers: [EventsController],
  providers: [EventsService, EventPolicy],
  exports: [EventsService], // read by the dashboard
})
export class CalendarModule {}
