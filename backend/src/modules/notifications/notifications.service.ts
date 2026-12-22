import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { CaseAccessService } from '../access/case-access.service.js';
import type { AuthUser } from '../users/users.types.js';
import {
  LATEST_LIMIT,
  type NewNotification,
  type NotificationDetails,
  type NotificationList,
  type NotificationView,
} from './notifications.types.js';
import { Notification, type NotificationDocument } from './schemas/notification.schema.js';

const NOTIFICATION_NOT_FOUND = 'Notification introuvable';

type PopulatedPaths = { case?: { _id: Types.ObjectId; reference: string } | null };
type PopulatedNotification = Omit<NotificationDocument, 'case'> & PopulatedPaths;

/**
 * Everyone's bell. Reading: only one's own notifications, without those of cases one can no longer
 * see. Writing: called by the features when something happens. Those methods never throw, like
 * ActivityService.log: the user's change is already saved, a missing notification must not turn it
 * into an error.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: Model<Notification>,
    private readonly caseAccess: CaseAccessService,
  ) {}

  /** The latest ones, newest first, and the number of unread ones. */
  async latest(actor: AuthUser): Promise<NotificationList> {
    const visible = await this.visibleFilter(actor);
    const [found, unreadCount] = await Promise.all([
      this.notificationModel
        .find(visible)
        .sort({ createdAt: -1, _id: -1 })
        .limit(LATEST_LIMIT)
        .populate<PopulatedPaths>('case', 'reference'),
      this.notificationModel.countDocuments({ $and: [visible, { readAt: null }] }),
    ]);
    return { items: found.map(toView), unreadCount };
  }

  /** 404 for a missing one and for someone else's: same answer. Reading it twice is fine. */
  async markRead(actor: AuthUser, id: string): Promise<void> {
    const mine: QueryFilter<Notification> = { $and: [{ _id: id }, await this.visibleFilter(actor)] };
    if (!(await this.notificationModel.exists(mine))) {
      throw new NotFoundException(NOTIFICATION_NOT_FOUND);
    }
    await this.notificationModel.updateOne(
      { $and: [mine, { readAt: null }] },
      { $set: { readAt: new Date() } },
    );
  }

  /** Everything created up to `until`: a reminder that arrived since stays unread. */
  async markAllRead(actor: AuthUser, until: Date): Promise<void> {
    await this.notificationModel.updateMany(
      { $and: [await this.visibleFilter(actor), { readAt: null, createdAt: { $lte: until } }] },
      { $set: { readAt: new Date() } },
    );
  }

  /** Creates the ones that don't exist yet (same user and key); returns how many. Never throws. */
  async notify(notifications: NewNotification[]): Promise<number> {
    if (notifications.length === 0) return 0;
    try {
      const existing = await this.notificationModel
        .find({ key: { $in: notifications.map(({ key }) => key) } })
        .select('user key')
        .lean();
      const known = new Set(existing.map(({ user, key }) => `${user.toString()} ${key}`));
      const missing = notifications.filter(({ userId, key }) => !known.has(`${userId} ${key}`));
      if (missing.length === 0) return 0;

      // Upserts, not inserts: if another instance creates the same one right now (Render runs two
      // during a deploy), this one changes nothing. The unique index settles exact ties.
      const now = new Date();
      const result = await this.notificationModel.bulkWrite(
        missing.map(({ userId, type, key, entityId, caseId, details }) => ({
          updateOne: {
            filter: { user: new Types.ObjectId(userId), key },
            update: {
              $setOnInsert: {
                type,
                entityId: new Types.ObjectId(entityId),
                ...(caseId && { case: new Types.ObjectId(caseId) }),
                details,
                createdAt: now,
              },
            },
            upsert: true,
            timestamps: false,
          },
        })),
        { ordered: false },
      );
      return result.upsertedCount;
    } catch (error) {
      this.warn('Notifications not created', error);
      return 0;
    }
  }

  /** The event, deadline or document was deleted, moved or done: its notifications are out of date. */
  async removeFor(entityId: string): Promise<void> {
    try {
      await this.notificationModel.deleteMany({ entityId });
    } catch (error) {
      this.warn(`Notifications of ${entityId} not removed`, error);
    }
  }

  /** An event without a case is only for its creator and participants: the others lose theirs. */
  async keepOnlyFor(entityId: string, userIds: string[]): Promise<void> {
    try {
      await this.notificationModel.deleteMany({ entityId, user: { $nin: userIds } });
    } catch (error) {
      this.warn(`Notifications of ${entityId} not removed`, error);
    }
  }

  /** Renamed (or a hearing turned into a meeting): existing notifications follow, still read or not. */
  async updateDetails(
    entityId: string,
    { title, eventType }: Pick<NotificationDetails, 'title' | 'eventType'>,
  ): Promise<void> {
    try {
      await this.notificationModel.updateMany(
        { entityId },
        { $set: { 'details.title': title, ...(eventType && { 'details.eventType': eventType }) } },
      );
    } catch (error) {
      this.warn(`Notifications of ${entityId} not updated`, error);
    }
  }

  /** The access rule: one's own, and about a case only while one can see it. */
  private async visibleFilter(actor: AuthUser): Promise<QueryFilter<Notification>> {
    const caseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    return {
      user: new Types.ObjectId(actor.id),
      // `case: null` also matches notifications without the field.
      $or: [{ case: null }, { case: { $in: caseIds.map((id) => new Types.ObjectId(id)) } }],
    };
  }

  private warn(what: string, error: unknown): void {
    this.logger.warn(`${what}: ${error instanceof Error ? error.message : 'unknown error'}`);
  }
}

function toView(found: PopulatedNotification): NotificationView {
  const { title, eventType, start, dueDate } = found.details;
  return {
    id: found._id.toString(),
    type: found.type,
    entityId: found.entityId.toString(),
    case: found.case ? { id: found.case._id.toString(), reference: found.case.reference } : null,
    details: {
      title,
      ...(eventType && { eventType }),
      ...(start && { start }),
      ...(dueDate && { dueDate }),
    },
    read: Boolean(found.readAt),
    createdAt: found.createdAt,
  };
}
