import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AuthorizationService } from '@nestjs/authorization';
import { Types, type Model, type PopulateOptions, type QueryFilter } from 'mongoose';
import { CaseAccessService } from '../access/case-access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { CaseDeadlinesService } from '../cases/case-deadlines.service.js';
import { CasePolicy } from '../cases/cases.policy.js';
import { CASE_ARCHIVED } from '../cases/cases.service.js';
import { dateToDay, todayDay } from '../cases/deadline-dates.js';
import type { CaseAssignment, CaseStatus } from '../cases/cases.types.js';
import { DocumentsService } from '../documents/documents.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { UsersService } from '../users/users.service.js';
import type { AuthUser } from '../users/users.types.js';
import type { CalendarQueryDto } from './dto/calendar-query.dto.js';
import type { CreateEventDto } from './dto/create-event.dto.js';
import type { UpdateEventDto } from './dto/update-event.dto.js';
import { DAY_MS, eventTimesError } from './event-times.js';
import { EventPolicy } from './events.policy.js';
import {
  MAX_CASE_EVENTS,
  MAX_EVENT_DAYS,
  MAX_RANGE_DAYS,
  type CalendarView,
  type EventType,
  type EventView,
} from './events.types.js';
import { CalendarEvent, type CalendarEventDocument } from './schemas/calendar-event.schema.js';

const EVENT_NOT_FOUND = 'Événement introuvable';
const BAD_RANGE = `La période doit durer entre 1 minute et ${MAX_RANGE_DAYS} jours`;
const UNKNOWN_PARTICIPANT = 'Un participant est introuvable';
const INACTIVE_PARTICIPANT = 'Un compte désactivé ne peut pas être ajouté aux participants';
const SOURCE_WITHOUT_CASE = 'Un événement créé depuis un document doit être lié à un dossier';
const SOURCE_OF_ANOTHER_CASE = 'Ce document appartient à un autre dossier';
const HEARING_EXISTS =
  'Ce dossier a déjà une audience ce jour-là. Pour en ajouter une autre, passez par le calendrier.';
const CHANGED_MEANWHILE =
  'L’événement vient d’être modifié par quelqu’un d’autre. Rechargez la page.';

type Assignees = { assignedLawyers: Types.ObjectId[]; assignedAssistants: Types.ObjectId[] };
type PopulatedCase = Assignees & {
  _id: Types.ObjectId;
  reference: string;
  title: string;
  status: CaseStatus;
  court?: string;
  client: Types.ObjectId;
};
type PopulatedPaths = {
  case?: PopulatedCase | null;
  sourceDocument?: { _id: Types.ObjectId; title: string } | null;
  participants: { _id: Types.ObjectId; name: string; isActive: boolean }[];
  createdBy: { _id: Types.ObjectId; name: string } | null;
};
type PopulatedEvent = Omit<CalendarEventDocument, keyof PopulatedPaths> & PopulatedPaths;

const POPULATE: PopulateOptions[] = [
  { path: 'case', select: 'reference title status court client assignedLawyers assignedAssistants' },
  { path: 'sourceDocument', select: 'title' },
  { path: 'participants', select: 'name isActive' },
  { path: 'createdBy', select: 'name' },
];

/**
 * Hearings, meetings and reminders. An event of a case follows the case's access rule and
 * nothing else: a participant or creator who isn't on the case (any more) doesn't see it.
 */
@Injectable()
export class EventsService {
  constructor(
    @InjectModel(CalendarEvent.name) private readonly eventModel: Model<CalendarEvent>,
    private readonly caseAccess: CaseAccessService,
    private readonly deadlinesService: CaseDeadlinesService,
    private readonly documentsService: DocumentsService,
    private readonly usersService: UsersService,
    private readonly activityService: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly authorization: AuthorizationService,
  ) {}

  /** What the calendar shows from `from` (included) to `to` (excluded), earliest first. */
  async calendar(actor: AuthUser, query: CalendarQueryDto): Promise<CalendarView> {
    const from = new Date(query.from);
    const to = new Date(query.to);
    const length = to.getTime() - from.getTime();
    if (length < 60_000 || length > MAX_RANGE_DAYS * DAY_MS) {
      throw new BadRequestException(BAD_RANGE);
    }

    const overlapping: QueryFilter<CalendarEvent> = {
      // No event lasts longer than MAX_EVENT_DAYS, so an older one can't still be going on.
      start: { $gte: new Date(from.getTime() - MAX_EVENT_DAYS * DAY_MS), $lt: to },
      $or: [{ start: { $gte: from } }, { end: { $gt: from } }],
    };
    const visible = await this.visibleFilter(actor);
    const [found, deadlines] = await Promise.all([
      this.eventModel
        .find({ $and: [visible, overlapping] })
        .sort({ start: 1, _id: 1 })
        .populate<PopulatedPaths>(POPULATE),
      this.deadlinesService.listBetween(actor, from, to),
    ]);
    const events = await Promise.all(found.map((event) => this.toView(actor, event)));
    return { events, deadlines };
  }

  /**
   * The next hearings and meetings (dashboard), earliest first. From the start of today, so this
   * morning's hearing stays on screen all day; one that began earlier shows until it ends.
   */
  async upcoming(actor: AuthUser, limit: number): Promise<EventView[]> {
    const now = new Date();
    const today = new Date(`${todayDay()}T00:00:00.000Z`);
    const notOver: QueryFilter<CalendarEvent> = {
      type: { $in: ['HEARING', 'MEETING'] },
      start: { $gte: new Date(today.getTime() - MAX_EVENT_DAYS * DAY_MS) },
      $or: [{ start: { $gte: today } }, { end: { $gt: now } }],
    };
    const found = await this.eventModel
      .find({ $and: [await this.visibleFilter(actor), notOver] })
      .sort({ start: 1, _id: 1 })
      .limit(limit)
      .populate<PopulatedPaths>(POPULATE);
    return Promise.all(found.map((event) => this.toView(actor, event)));
  }

  /** Hearings the user can see that start from `from` (included) to `to` (excluded). */
  async countHearings(actor: AuthUser, { from, to }: { from: Date; to: Date }): Promise<number> {
    const visible = await this.visibleFilter(actor);
    return this.eventModel.countDocuments({
      $and: [visible, { type: 'HEARING', start: { $gte: from, $lt: to } }],
    });
  }

  /** Every event of one case, latest first. 404 when the case isn't the user's. */
  async listForCase(actor: AuthUser, caseId: string): Promise<EventView[]> {
    const kase = await this.caseAccess.findAccessible(actor, caseId);
    const found = await this.eventModel
      .find({ case: kase._id })
      .sort({ start: -1, _id: -1 })
      .limit(MAX_CASE_EVENTS)
      .populate<PopulatedPaths>(POPULATE);
    return Promise.all(found.map((event) => this.toView(actor, event)));
  }

  /**
   * What is coming in one case (case page): the next hearing, the first `limit` events and how many
   * there are. From the start of today, like `upcoming`. 404 when the case isn't the user's.
   */
  async upcomingForCase(
    actor: AuthUser,
    caseId: string,
    limit: number,
  ): Promise<{ nextHearing: EventView | null; events: EventView[]; total: number }> {
    const kase = await this.caseAccess.findAccessible(actor, caseId);
    const today = new Date(`${todayDay()}T00:00:00.000Z`);
    const coming: QueryFilter<CalendarEvent> = {
      case: kase._id,
      $or: [{ start: { $gte: today } }, { end: { $gte: today } }],
    };
    const find = (filter: QueryFilter<CalendarEvent>, count: number) =>
      this.eventModel
        .find(filter)
        .sort({ start: 1, _id: 1 })
        .limit(count)
        .populate<PopulatedPaths>(POPULATE);
    const [hearings, events, total] = await Promise.all([
      find({ ...coming, type: 'HEARING' }, 1),
      find(coming, limit),
      this.eventModel.countDocuments(coming),
    ]);
    const [nextHearing = null] = await Promise.all(hearings.map((event) => this.toView(actor, event)));
    return { nextHearing, events: await Promise.all(events.map((event) => this.toView(actor, event))), total };
  }

  async findOne(actor: AuthUser, id: string): Promise<EventView> {
    return this.toView(actor, await this.findVisible(actor, id));
  }

  async create(actor: AuthUser, dto: CreateEventDto): Promise<EventView> {
    const kase = dto.case ? await this.caseAccess.findAccessible(actor, dto.case) : null; // 404 first
    if (kase) {
      await this.authorization.authorize(CasePolicy, 'manageEvents', actor, assignmentOf(kase)); // then 403
      if (kase.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);
    }

    const start = new Date(dto.start);
    const end = dto.end === undefined ? undefined : new Date(dto.end);
    checkTimes(start, end ?? null);
    const participants = dto.participants ?? [];
    await this.checkNewParticipants(participants, kase);
    if (dto.sourceDocument) {
      await this.checkSource(actor, dto.sourceDocument, kase?._id ?? null, dto.type, start);
    }

    const created = await this.eventModel.create({
      title: dto.title,
      type: dto.type,
      start,
      end,
      location: dto.location,
      case: kase?._id,
      sourceDocument: dto.sourceDocument,
      participants,
      reminderMinutesBefore: dto.reminderMinutesBefore,
      createdBy: actor.id,
    });
    const event = await this.findVisible(actor, created._id.toString());
    await this.log(actor, event, 'CREATED');
    return this.toView(actor, event);
  }

  /** Changes only the fields sent. The new start and end are checked together. */
  async update(actor: AuthUser, id: string, dto: UpdateEventDto): Promise<EventView> {
    const current = await this.findManageable(actor, id);

    const $set: {
      title?: string;
      type?: EventType;
      start?: Date;
      end?: Date;
      location?: string;
      participants?: string[];
      reminderMinutesBefore?: number;
    } = {};
    const $unset: { end?: 1; location?: 1; reminderMinutesBefore?: 1 } = {};

    if (dto.title !== undefined && dto.title !== current.title) $set.title = dto.title;
    if (dto.type !== undefined && dto.type !== current.type) $set.type = dto.type;

    const start = dto.start === undefined ? current.start : new Date(dto.start);
    const currentEnd = current.end ?? null;
    let end = currentEnd;
    if (dto.end !== undefined) end = dto.end === null ? null : new Date(dto.end);
    checkTimes(start, end);
    if (start.getTime() !== current.start.getTime()) $set.start = start;
    if (end?.getTime() !== currentEnd?.getTime()) {
      if (end) $set.end = end;
      else $unset.end = 1;
    }

    if (dto.location !== undefined && dto.location !== (current.location ?? null)) {
      if (dto.location === null) $unset.location = 1;
      else $set.location = dto.location;
    }
    const reminder = dto.reminderMinutesBefore;
    if (reminder !== undefined && reminder !== (current.reminderMinutesBefore ?? null)) {
      if (reminder === null) $unset.reminderMinutesBefore = 1;
      else $set.reminderMinutesBefore = reminder;
    }

    if (dto.participants !== undefined) {
      const before = current.participants.map((user) => user._id.toString());
      const added = dto.participants.filter((userId) => !before.includes(userId));
      // Only people added now are checked: someone deactivated later may stay on the event.
      await this.checkNewParticipants(added, current.case ?? null);
      if (added.length > 0 || dto.participants.length !== before.length) {
        $set.participants = dto.participants;
      }
    }

    const fields = [...Object.keys($set), ...Object.keys($unset)];
    if (fields.length === 0) return this.toView(actor, current);

    // Only if nobody changed the event since it was read: start and end were checked together.
    const { matchedCount } = await this.eventModel.updateOne(
      { _id: id, updatedAt: current.updatedAt },
      {
        ...(Object.keys($set).length > 0 && { $set }),
        ...(Object.keys($unset).length > 0 && { $unset }),
      },
      { runValidators: true },
    );
    if (matchedCount === 0) throw new ConflictException(CHANGED_MEANWHILE);

    if ($set.start) {
      await this.notifications.removeFor(id); // the new time is announced again
    } else if ($set.title || $set.type) {
      await this.notifications.updateDetails(id, {
        title: $set.title ?? current.title,
        eventType: $set.type ?? current.type,
      });
    }
    if ($set.participants && !current.case) {
      const { createdBy } = creatorOf(current);
      await this.notifications.keepOnlyFor(id, [
        ...(createdBy ? [createdBy] : []),
        ...$set.participants,
      ]);
    }

    const updated = await this.findVisible(actor, id);
    await this.log(actor, updated, 'UPDATED', fields);
    return this.toView(actor, updated);
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    const event = await this.findManageable(actor, id);
    const { deletedCount } = await this.eventModel.deleteOne({ _id: id });
    if (deletedCount === 0) throw new NotFoundException(EVENT_NOT_FOUND); // deleted meanwhile
    await this.notifications.removeFor(id);
    await this.log(actor, event, 'DELETED');
  }

  /**
   * The access rule. Events of a case: only through the case. Events without a case: the
   * creator and the participants; an admin sees them all.
   */
  private async visibleFilter(actor: AuthUser): Promise<QueryFilter<CalendarEvent>> {
    const caseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    const userId = new Types.ObjectId(actor.id);
    return {
      $or: [
        { case: { $in: caseIds.map((id) => new Types.ObjectId(id)) } },
        // `case: null` also matches events where the field is missing.
        actor.role === 'ADMIN'
          ? { case: null }
          : { case: null, $or: [{ createdBy: userId }, { participants: userId }] },
      ],
    };
  }

  /** 404 for a missing event and for one the user can't see: same answer. */
  private async findVisible(actor: AuthUser, id: string): Promise<PopulatedEvent> {
    const visible = await this.visibleFilter(actor);
    const event = await this.eventModel
      .findOne({ $and: [{ _id: id }, visible] })
      .populate<PopulatedPaths>(POPULATE);
    if (!event) throw new NotFoundException(EVENT_NOT_FOUND);
    return event;
  }

  /** 404, then 403 without the right to change it, then 400 if its case is archived. */
  private async findManageable(actor: AuthUser, id: string): Promise<PopulatedEvent> {
    const event = await this.findVisible(actor, id);
    if (event.case) {
      const assignment = assignmentOf(event.case);
      await this.authorization.authorize(CasePolicy, 'manageEvents', actor, assignment);
      if (event.case.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);
    } else {
      await this.authorization.authorize(EventPolicy, 'manage', actor, creatorOf(event));
    }
    return event;
  }

  /**
   * People being added must exist and be active. On a case event they must also have access to
   * the case: otherwise they would be invited to something they can't see.
   */
  private async checkNewParticipants(ids: string[], kase: Assignees | null): Promise<void> {
    if (ids.length === 0) return;
    const users = await this.usersService.findByIds(ids);
    if (users.length !== ids.length) throw new BadRequestException(UNKNOWN_PARTICIPANT);
    if (users.some((user) => !user.isActive)) throw new BadRequestException(INACTIVE_PARTICIPANT);
    if (!kase) return;
    const { assignedLawyers, assignedAssistants } = assignmentOf(kase);
    const assigned = [...assignedLawyers, ...assignedAssistants];
    const outsider = users.find((user) => user.role !== 'ADMIN' && !assigned.includes(user.id));
    if (outsider) {
      throw new BadRequestException(
        `${outsider.name} n’a pas accès à ce dossier et ne verrait pas l’événement`,
      );
    }
  }

  /**
   * An event created from a document's date: the document must be one of the case's (404 when the
   * user can't see it). The convocation, the letter and the invoice often announce the same
   * hearing, so a second one on that day is refused; adding it by hand stays possible.
   */
  private async checkSource(
    actor: AuthUser,
    documentId: string,
    caseId: Types.ObjectId | null,
    type: EventType,
    start: Date,
  ): Promise<void> {
    if (!caseId) throw new BadRequestException(SOURCE_WITHOUT_CASE);
    const source = await this.documentsService.findOne(actor, documentId);
    if (source.case?.id !== caseId.toString()) {
      throw new BadRequestException(SOURCE_OF_ANOTHER_CASE);
    }
    if (type !== 'HEARING') return;
    // The UTC day, which is Morocco's day too (see deadline-dates.ts).
    const day = new Date(`${dateToDay(start)}T00:00:00.000Z`);
    const nextDay = new Date(day.getTime() + DAY_MS);
    const existing = await this.eventModel.exists({
      case: caseId,
      type: 'HEARING',
      start: { $gte: day, $lt: nextDay },
    });
    if (existing) throw new ConflictException(HEARING_EXISTS);
  }

  /** On the client's timeline, for events of a case only: the others concern no client. */
  private async log(
    actor: AuthUser,
    event: PopulatedEvent,
    action: 'CREATED' | 'UPDATED' | 'DELETED',
    fields?: string[],
  ): Promise<void> {
    if (!event.case) return;
    await this.activityService.log({
      entityType: 'EVENT',
      entityId: event._id.toString(),
      clientId: event.case.client.toString(),
      caseId: event.case._id.toString(),
      action,
      userId: actor.id,
      details: { label: event.title, ...(fields && { fields }) },
    });
  }

  private async toView(actor: AuthUser, event: PopulatedEvent): Promise<EventView> {
    const kase = event.case ?? null;
    const allowed = kase
      ? await this.authorization.can(CasePolicy, 'manageEvents', actor, assignmentOf(kase))
      : await this.authorization.can(EventPolicy, 'manage', actor, creatorOf(event));
    return {
      id: event._id.toString(),
      title: event.title,
      type: event.type,
      start: event.start,
      ...(event.end && { end: event.end }),
      ...(event.location && { location: event.location }),
      case: kase
        ? {
            id: kase._id.toString(),
            reference: kase.reference,
            title: kase.title,
            status: kase.status,
            ...(kase.court && { court: kase.court }),
          }
        : null,
      sourceDocument: event.sourceDocument
        ? { id: event.sourceDocument._id.toString(), title: event.sourceDocument.title }
        : null,
      participants: event.participants.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        isActive: user.isActive,
      })),
      // 0 is a real value: "at the time of the event".
      ...(typeof event.reminderMinutesBefore === 'number' && {
        reminderMinutesBefore: event.reminderMinutesBefore,
      }),
      createdBy: event.createdBy
        ? { id: event.createdBy._id.toString(), name: event.createdBy.name }
        : null,
      permissions: { manage: allowed && kase?.status !== 'ARCHIVED' },
    };
  }
}

function checkTimes(start: Date, end: Date | null): void {
  const problem = eventTimesError(start, end);
  if (problem) throw new BadRequestException(problem);
}

function creatorOf(event: PopulatedEvent): { createdBy: string } {
  return { createdBy: event.createdBy?._id.toString() ?? '' };
}

function assignmentOf(kase: Assignees): CaseAssignment {
  return {
    assignedLawyers: kase.assignedLawyers.map((userId) => userId.toString()),
    assignedAssistants: kase.assignedAssistants.map((userId) => userId.toString()),
  };
}
