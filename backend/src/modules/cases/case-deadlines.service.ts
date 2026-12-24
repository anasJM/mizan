import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AuthorizationService } from '@nestjs/authorization';
import type { Model } from 'mongoose';
import { CaseAccessService } from '../access/case-access.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AuthUser } from '../users/users.types.js';
import { CasePolicy } from './cases.policy.js';
import { CASE_ARCHIVED, CHANGED_MEANWHILE, CasesService } from './cases.service.js';
import {
  ONGOING_STATUSES,
  type CaseDeadlineItem,
  type CaseView,
  type DeadlineFigures,
  type PendingDeadlines,
} from './cases.types.js';
import { dateToDay, dayToDate, todayDay } from './deadline-dates.js';
import { MAX_DEADLINES } from './dto/case-rules.js';
import type { CreateDeadlineDto } from './dto/create-deadline.dto.js';
import type { UpdateDeadlineDto } from './dto/update-deadline.dto.js';
import { Case, type CaseDocument, type DeadlineDocument } from './schemas/case.schema.js';

const DAY_MS = 86_400_000;
const DEADLINE_NOT_FOUND = 'Échéance introuvable';
const TOO_MANY_DEADLINES = `Un dossier ne peut pas avoir plus de ${MAX_DEADLINES} échéances`;

/**
 * Deadlines embedded in a case. Admins and everyone assigned to the case (assistants
 * included) manage them; an archived case is read-only. Each call returns the whole case,
 * so the page shows the new list and the "next deadline" at once. Not logged in the history.
 */
@Injectable()
export class CaseDeadlinesService {
  constructor(
    @InjectModel(Case.name) private readonly caseModel: Model<Case>,
    private readonly caseAccess: CaseAccessService,
    private readonly casesService: CasesService,
    private readonly notifications: NotificationsService,
    private readonly authorization: AuthorizationService,
  ) {}

  /**
   * Deadlines of the user's cases from `from` (included) to `to` (excluded), by day. A deadline
   * counts at 12:00 UTC of its day, so it falls in the right day whatever the caller's time zone.
   */
  async listBetween(actor: AuthUser, from: Date, to: Date): Promise<CaseDeadlineItem[]> {
    const cases = await this.caseModel
      .find({
        $and: [
          this.caseAccess.caseFilter(actor),
          { deadlines: { $elemMatch: { dueDate: { $gte: from, $lt: to } } } },
        ],
      })
      .select('reference title status deadlines');
    return toItems(cases, ({ dueDate }) => dueDate >= from && dueDate < to);
  }

  /**
   * What's left to do in the user's ongoing cases (dashboard): overdue, or due within `days` days.
   * Closed and archived cases are left out: nobody works on them any more. `items` keeps half its
   * places for the coming days, so a long list of overdue ones never hides them.
   */
  async pending(actor: AuthUser, days: number, limit: number): Promise<PendingDeadlines> {
    const today = todayDay();
    const last = new Date(dayToDate(today).getTime() + days * DAY_MS);
    const cases = await this.caseModel
      .find({
        $and: [
          this.caseAccess.caseFilter(actor),
          { status: { $in: ONGOING_STATUSES } },
          { deadlines: { $elemMatch: { done: false, dueDate: { $lte: last } } } },
        ],
      })
      .select('reference title status deadlines');
    const items = toItems(cases, ({ done, dueDate }) => !done && dueDate <= last);
    const overdue = items.filter(({ dueDate }) => dueDate < today);
    const upcoming = items.slice(overdue.length); // sorted by day
    const places = Math.max(Math.floor(limit / 2), limit - overdue.length);
    const upcomingShown = upcoming.slice(0, places);
    return {
      items: [...overdue.slice(0, limit - upcomingShown.length), ...upcomingShown],
      total: items.length,
      overdueCount: overdue.length,
      overdueCaseCount: new Set(overdue.map((item) => item.case.id)).size,
    };
  }

  /**
   * Counts for the dashboard, in the user's ongoing cases: deadlines per day from `from` (included)
   * to `to` (excluded), and how many were overdue when the day `overdueOn` began. That last one is
   * worked out from today's data: a deadline deleted, moved or reopened since isn't seen as it was.
   */
  async figures(
    actor: AuthUser,
    { overdueOn, from, to }: { overdueOn: Date; from: Date; to: Date },
  ): Promise<DeadlineFigures> {
    const [result] = await this.caseModel.aggregate<{
      overdue: { count: number }[];
      byDay: { _id: { day: string; done: boolean }; count: number }[];
    }>([
      {
        $match: {
          $and: [this.caseAccess.caseFilter(actor), { status: { $in: ONGOING_STATUSES } }],
        },
      },
      { $project: { deadlines: 1 } },
      { $unwind: '$deadlines' },
      {
        $facet: {
          overdue: [
            {
              $match: {
                'deadlines.dueDate': { $lt: overdueOn },
                $or: [{ 'deadlines.done': false }, { 'deadlines.doneAt': { $gte: overdueOn } }],
              },
            },
            { $count: 'count' },
          ],
          byDay: [
            { $match: { 'deadlines.dueDate': { $gte: from, $lt: to } } },
            {
              $group: {
                _id: {
                  day: { $dateToString: { format: '%Y-%m-%d', date: '$deadlines.dueDate' } },
                  done: '$deadlines.done',
                },
                count: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]);
    const byDay = (result?.byDay ?? []).map(({ _id, count }) => ({ ..._id, count }));
    return {
      overdueBefore: result?.overdue[0]?.count ?? 0,
      todoByDay: byDay.filter(({ done }) => !done).map(({ day, count }) => ({ day, count })),
      doneByDay: byDay.filter(({ done }) => done).map(({ day, count }) => ({ day, count })),
    };
  }

  async add(actor: AuthUser, caseId: string, dto: CreateDeadlineDto): Promise<CaseView> {
    const current = await this.writableCase(actor, caseId);
    if (current.deadlines.length >= MAX_DEADLINES) {
      throw new BadRequestException(TOO_MANY_DEADLINES);
    }

    // The conditions re-check, in the write itself, what was read above.
    const updated = await this.caseModel.findOneAndUpdate(
      {
        _id: caseId,
        status: { $ne: 'ARCHIVED' },
        [`deadlines.${MAX_DEADLINES - 1}`]: { $exists: false },
      },
      { $push: { deadlines: { title: dto.title, dueDate: dayToDate(dto.dueDate), done: false } } },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw new ConflictException(CHANGED_MEANWHILE);
    return this.casesService.findOne(actor, caseId);
  }

  /** Changes only what differs; marking done twice keeps the first `doneAt`. */
  async update(
    actor: AuthUser,
    caseId: string,
    deadlineId: string,
    dto: UpdateDeadlineDto,
  ): Promise<CaseView> {
    const current = await this.writableCase(actor, caseId);
    const deadline = current.deadlines.id(deadlineId);
    if (!deadline) throw new NotFoundException(DEADLINE_NOT_FOUND);

    const $set: Record<string, string | Date | boolean> = {};
    const $unset: Record<string, 1> = {};
    if (dto.title !== undefined && dto.title !== deadline.title) {
      $set['deadlines.$.title'] = dto.title;
    }
    if (dto.dueDate !== undefined && dto.dueDate !== dateToDay(deadline.dueDate)) {
      $set['deadlines.$.dueDate'] = dayToDate(dto.dueDate);
    }
    if (dto.done !== undefined && dto.done !== deadline.done) {
      $set['deadlines.$.done'] = dto.done;
      if (dto.done) $set['deadlines.$.doneAt'] = new Date();
      else $unset['deadlines.$.doneAt'] = 1;
    }
    if (Object.keys($set).length === 0) return this.casesService.findOne(actor, caseId);

    const updated = await this.caseModel.findOneAndUpdate(
      { _id: caseId, status: { $ne: 'ARCHIVED' }, 'deadlines._id': deadlineId },
      { $set, ...(Object.keys($unset).length > 0 && { $unset }) },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw new ConflictException(CHANGED_MEANWHILE);
    // Done or moved: its reminders are out of date (a new day is announced again).
    if ($set['deadlines.$.done'] === true || $set['deadlines.$.dueDate']) {
      await this.notifications.removeFor(deadlineId);
    } else if (dto.title !== undefined) {
      await this.notifications.updateDetails(deadlineId, { title: dto.title });
    }
    return this.casesService.findOne(actor, caseId);
  }

  /** Removed for good: a mistyped deadline isn't worth keeping. */
  async remove(actor: AuthUser, caseId: string, deadlineId: string): Promise<CaseView> {
    const current = await this.writableCase(actor, caseId);
    if (!current.deadlines.id(deadlineId)) throw new NotFoundException(DEADLINE_NOT_FOUND);

    const updated = await this.caseModel.findOneAndUpdate(
      { _id: caseId, status: { $ne: 'ARCHIVED' } },
      { $pull: { deadlines: { _id: deadlineId } } },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ConflictException(CHANGED_MEANWHILE);
    await this.notifications.removeFor(deadlineId);
    return this.casesService.findOne(actor, caseId);
  }

  /** 404 if the case isn't the user's, 403 without `manageDeadlines`, 400 if archived. */
  private async writableCase(actor: AuthUser, caseId: string): Promise<CaseDocument> {
    const current = await this.caseAccess.findAccessible(actor, caseId);
    await this.authorization.authorize(CasePolicy, 'manageDeadlines', actor, {
      assignedLawyers: current.assignedLawyers.map((userId) => userId.toString()),
      assignedAssistants: current.assignedAssistants.map((userId) => userId.toString()),
    });
    if (current.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);
    return current;
  }
}

/** The chosen deadlines of these cases, each with its case, by day (then by creation). */
function toItems(
  cases: CaseDocument[],
  keep: (deadline: DeadlineDocument) => boolean,
): CaseDeadlineItem[] {
  return cases
    .flatMap((kase) =>
      kase.deadlines.filter(keep).map((deadline) => ({
        id: deadline._id.toString(),
        title: deadline.title,
        dueDate: dateToDay(deadline.dueDate),
        done: deadline.done,
        case: {
          id: kase._id.toString(),
          reference: kase.reference,
          title: kase.title,
          status: kase.status,
        },
      })),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
}
