import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { CalendarEvent, CalendarEventSchema } from '../calendar/schemas/calendar-event.schema.js';
import { Case, CaseSchema } from '../cases/schemas/case.schema.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationScheduler } from './notification-scheduler.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';
import { Notification, NotificationSchema } from './schemas/notification.schema.js';

/**
 * Imported by cases, calendar, documents and AI, which create or remove notifications. So it
 * imports none of them: it registers the models it reads itself (like AccessModule with Case).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
      { name: CalendarEvent.name, schema: CalendarEventSchema },
      { name: Case.name, schema: CaseSchema },
    ]),
    AccessModule, // CaseAccessService: hides notifications of cases the user can't see
    UsersModule, // UsersService: only active accounts are notified
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationScheduler],
  exports: [NotificationsService],
})
export class NotificationsModule {}
