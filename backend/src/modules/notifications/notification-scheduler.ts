import { Injectable, Logger, type BeforeApplicationShutdown } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { MAX_REMINDER_MINUTES } from '../calendar/events.types.js';
import { CalendarEvent } from '../calendar/schemas/calendar-event.schema.js';
import { ONGOING_STATUSES, type CaseStatus } from '../cases/cases.types.js';
import { dateToDay, dayToDate, todayDay } from '../cases/deadline-dates.js';
import { Case } from '../cases/schemas/case.schema.js';
import { UsersService } from '../users/users.service.js';
import {
  deadlineKey,
  dueDeadlineReminder,
  dueEventReminder,
  eventKey,
  MINUTE_MS,
  recipients,
  START_GRACE_MS,
} from './due-reminders.js';
import { NotificationsService } from './notifications.service.js';
import type { NewNotification } from './notifications.types.js';
import { Notification } from './schemas/notification.schema.js';

const TICK_MS = 60_000;
/** The first deadline reminder comes 7 days before; one more day to be on the safe side. */
const DEADLINE_WINDOW_MS = 8 * 86_400_000;

type Team = { assignedLawyers: Types.ObjectId[]; assignedAssistants: Types.ObjectId[] };
type EventCase = Team & { _id: Types.ObjectId; status: CaseStatus };
/** A reminder that is due, before we know which accounts are active. */
type DueReminder = Omit<NewNotification, 'userId'> & { team: string[] | null; invited: string[] };

/**
 * Every minute: which reminders are due now, and which of them were never sent? Nothing is
 * scheduled in advance and nothing is kept in memory, so a restart, a night asleep on Render or an
 * event moved to another day needs no special case.
 *
 * Started by main.ts only, like DocumentAnalysisWorker: `npm run seed` never sends anything.
 */
@Injectable()
export class NotificationScheduler implements BeforeApplicationShutdown {
  private readonly logger = new Logger(NotificationScheduler.name);
  private timer?: NodeJS.Timeout;
  private started = false;
  /** The tick in progress: never two at once, and shutdown waits for it. */
  private current?: Promise<void>;

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<Notification>,
    @InjectModel(CalendarEvent.name) private readonly eventModel: Model<CalendarEvent>,
    @InjectModel(Case.name) private readonly caseModel: Model<Case>,
    private readonly usersService: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Called once by main.ts after the server listens. */
  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    try {
      // Builds the indexes first: the unique one is what prevents duplicates.
      await this.notificationModel.init();
    } catch (error) {
      this.logger.error('Notification indexes not built', error instanceof Error ? error.stack : undefined);
    }
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.logger.log('Notification scheduler started');
    this.tick();
  }

  /** NestJS lifecycle hook: called on SIGTERM, before Mongoose closes its connection. */
  async beforeApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await this.current;
  }

  private tick(): void {
    if (this.current) return;
    this.current = this.sendDue()
      .catch((error: unknown) => {
        // A database error: the next tick tries again.
        this.logger.error('Reminders failed', error instanceof Error ? error.stack : undefined);
      })
      .finally(() => {
        this.current = undefined;
      });
  }

  private async sendDue(): Promise<void> {
    const now = new Date();
    const due = [...(await this.dueEvents(now)), ...(await this.dueDeadlines())];
    if (due.length === 0) return;

    const involved = new Set(due.flatMap(({ team, invited }) => [...(team ?? []), ...invited]));
    const users = new Map(
      (await this.usersService.findByIds([...involved])).map((user) => [user.id, user]),
    );
    const sent = await this.notifications.notify(
      due.flatMap(({ team, invited, ...reminder }) =>
        recipients(team, invited, users).map((userId) => ({ ...reminder, userId })),
      ),
    );
    if (sent > 0) this.logger.log(`${sent} reminders sent`);
  }

  /** Not for an archived case. A closed one keeps its hearings: they still take place. */
  private async dueEvents(now: Date): Promise<DueReminder[]> {
    const events = await this.eventModel
      .find({
        start: {
          $gte: new Date(now.getTime() - START_GRACE_MS),
          $lte: new Date(now.getTime() + MAX_REMINDER_MINUTES * MINUTE_MS),
        },
        $or: [{ type: 'HEARING' }, { reminderMinutesBefore: { $ne: null } }],
      })
      .populate<{ case?: EventCase | null }>('case', 'status assignedLawyers assignedAssistants');

    const due: DueReminder[] = [];
    for (const event of events) {
      const minutes = dueEventReminder(event, now);
      if (minutes === null || event.case?.status === 'ARCHIVED') continue;
      const id = event._id.toString();
      due.push({
        type: 'EVENT_REMINDER',
        key: eventKey(id, event.start, minutes),
        entityId: id,
        ...(event.case && { caseId: event.case._id.toString() }),
        details: { title: event.title, eventType: event.type, start: event.start },
        team: event.case ? teamOf(event.case) : null,
        invited: [event.createdBy, ...event.participants].map((userId) => userId.toString()),
      });
    }
    return due;
  }

  /** Ongoing cases only, like the dashboard: nobody works on the deadlines of a closed case. */
  private async dueDeadlines(): Promise<DueReminder[]> {
    const today = todayDay();
    const from = dayToDate(today);
    const cases = await this.caseModel
      .find({
        status: { $in: ONGOING_STATUSES },
        deadlines: {
          $elemMatch: {
            done: false,
            dueDate: { $gte: from, $lte: new Date(from.getTime() + DEADLINE_WINDOW_MS) },
          },
        },
      })
      .select('assignedLawyers assignedAssistants deadlines');

    return cases.flatMap((kase) =>
      kase.deadlines.flatMap((deadline): DueReminder[] => {
        const dueDate = dateToDay(deadline.dueDate);
        const days = dueDeadlineReminder({ dueDate, done: deadline.done }, today);
        if (days === null) return [];
        const id = deadline._id.toString();
        return [
          {
            type: 'DEADLINE_REMINDER',
            key: deadlineKey(id, dueDate, days),
            entityId: id,
            caseId: kase._id.toString(),
            details: { title: deadline.title, dueDate },
            team: teamOf(kase),
            invited: [],
          },
        ];
      }),
    );
  }
}

function teamOf(kase: Team): string[] {
  return [...kase.assignedLawyers, ...kase.assignedAssistants].map((userId) => userId.toString());
}
