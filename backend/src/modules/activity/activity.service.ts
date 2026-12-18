import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter } from 'mongoose';
import type { Paginated } from '../users/users.types.js';
import type { ActivityEntry, NewActivity } from './activity.types.js';
import { ActivityLog } from './schemas/activity-log.schema.js';

type PopulatedUser = { _id: { toString(): string }; name: string } | null;

/**
 * The activity journal: feature services record what happened (who, what,
 * which record, when) and the client page reads it as a timeline.
 */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(@InjectModel(ActivityLog.name) private readonly activityModel: Model<ActivityLog>) {}

  /**
   * Records one entry. Never throws: the user's change is already saved, and a
   * missing history line must not turn it into an error.
   */
  async log(entry: NewActivity): Promise<void> {
    try {
      await this.activityModel.create({
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        user: entry.userId,
        client: entry.clientId,
        case: entry.caseId,
        details: entry.details,
      });
    } catch (error) {
      this.logger.error(
        `Could not log ${entry.action} on ${entry.entityType} ${entry.entityId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * A client's timeline, newest first. Entries about a case are kept only when that case
   * is in `accessibleCaseIds` (CaseAccessService.getAccessibleCaseIds: every case for an
   * admin), so a reader never learns about a case they can't open.
   */
  async listForClient(
    clientId: string,
    { page, limit }: { page: number; limit: number },
    accessibleCaseIds: string[],
  ): Promise<Paginated<ActivityEntry>> {
    const filter: QueryFilter<ActivityLog> = {
      client: clientId,
      // `case: null` matches entries with no case (client changes).
      $or: [{ case: null }, { case: { $in: accessibleCaseIds } }],
    };
    const [entries, total] = await Promise.all([
      this.activityModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate<{ user: PopulatedUser }>('user', 'name'),
      this.activityModel.countDocuments(filter),
    ]);

    const data: ActivityEntry[] = entries.map((entry) => ({
      id: entry._id.toString(),
      entityType: entry.entityType,
      entityId: entry.entityId.toString(),
      ...(entry.case && { caseId: entry.case.toString() }),
      action: entry.action,
      user: entry.user ? { id: entry.user._id.toString(), name: entry.user.name } : null,
      details: entry.details,
      createdAt: entry.createdAt,
    }));
    return { data, total, page, limit };
  }
}
