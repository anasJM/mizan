import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter } from 'mongoose';
import { clientDisplayName } from '../clients/client-name.js';
import type { ClientType } from '../clients/clients.types.js';
import type { Paginated } from '../users/users.types.js';
import type { ActivityEntry, NewActivity } from './activity.types.js';
import { ActivityLog, type ActivityLogDocument } from './schemas/activity-log.schema.js';

type PopulatedUser = { _id: { toString(): string }; name: string } | null;
type PopulatedClient = {
  _id: { toString(): string };
  type: ClientType;
  firstName?: string;
  lastName?: string;
  companyName?: string;
} | null;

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
      ...visibleWith(accessibleCaseIds),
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

    return { data: entries.map(toEntry), total, page, limit };
  }

  /** The latest entries about one case. The caller must have checked that the reader can open it. */
  async listForCase(caseId: string, limit: number): Promise<ActivityEntry[]> {
    const entries = await this.activityModel
      .find({ case: caseId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .populate<{ user: PopulatedUser }>('user', 'name');
    return entries.map(toEntry);
  }

  /** The latest entries, all clients together, each with its client. Same rule as `listForClient`. */
  async listRecent(accessibleCaseIds: string[], limit: number): Promise<ActivityEntry[]> {
    const entries = await this.activityModel
      .find(visibleWith(accessibleCaseIds))
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .populate<{ user: PopulatedUser }>('user', 'name')
      .populate<{ client?: PopulatedClient }>('client', 'type firstName lastName companyName');
    return entries.map((entry) => ({
      ...toEntry(entry),
      ...(entry.client && {
        client: { id: entry.client._id.toString(), displayName: clientDisplayName(entry.client) },
      }),
    }));
  }
}

/** Entries with no case (client changes: clients are shared), or about a case the reader can open. */
function visibleWith(accessibleCaseIds: string[]): QueryFilter<ActivityLog> {
  return { $or: [{ case: null }, { case: { $in: accessibleCaseIds } }] };
}

function toEntry(
  entry: Omit<ActivityLogDocument, 'user' | 'client'> & { user: PopulatedUser },
): ActivityEntry {
  return {
    id: entry._id.toString(),
    entityType: entry.entityType,
    entityId: entry.entityId.toString(),
    ...(entry.case && { caseId: entry.case.toString() }),
    action: entry.action,
    user: entry.user ? { id: entry.user._id.toString(), name: entry.user.name } : null,
    details: entry.details,
    createdAt: entry.createdAt,
  };
}
