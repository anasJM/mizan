import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AuthorizationService } from '@nestjs/authorization';
import { Types, type Model, type PopulateOptions, type QueryFilter } from 'mongoose';
import { escapeRegex } from '../../common/utils/mongo.js';
import {
  inOrderOf,
  parseSort,
  sortedPageIds,
  type Sort,
  type SortRule,
} from '../../common/utils/sorting.js';
import { CASE_NOT_FOUND, CaseAccessService } from '../access/case-access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { clientDisplayName, clientNameExpression } from '../clients/client-name.js';
import { ClientsService } from '../clients/clients.service.js';
import type { ClientStatus, ClientType } from '../clients/clients.types.js';
import { UsersService } from '../users/users.service.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { CasePolicy } from './cases.policy.js';
import {
  CASE_TEXT_FIELDS,
  ONGOING_STATUSES,
  type AssigneeView,
  type CaseAssignment,
  type CaseFigures,
  type CaseListItem,
  type CaseStatus,
  type CaseTextField,
  type CaseType,
  type CaseView,
  type DeadlineView,
  type LawyerWorkload,
  type SettableStatus,
} from './cases.types.js';
import { addDays, dateToDay, startOfDay, todayDay } from './deadline-dates.js';
import type { CreateCaseDto } from './dto/create-case.dto.js';
import { CASE_SORTS, type CaseSort, type ListCasesQueryDto } from './dto/list-cases-query.dto.js';
import type { UpdateCaseDto } from './dto/update-case.dto.js';
import { Case, type CaseDocument, type DeadlineDocument } from './schemas/case.schema.js';
import { Counter } from './schemas/counter.schema.js';

const CLIENT_ARCHIVED = 'Ce client est archivé : restaurez-le avant de lui ouvrir un dossier';
const NO_LAWYER = 'Assignez au moins un avocat au dossier';
const BAD_LAWYER = 'Les avocats assignés doivent être des comptes Avocat ou Administrateur';
const BAD_ASSISTANT = 'Les assistants assignés doivent être des comptes Assistant';
const INACTIVE_ASSIGNEE = 'Un compte désactivé ne peut pas être assigné à un dossier';
const CANT_REMOVE_SELF = 'Vous ne pouvez pas vous retirer vous-même de ce dossier';
export const CASE_ARCHIVED = 'Ce dossier est archivé. Restaurez-le pour le modifier.';
export const CHANGED_MEANWHILE =
  'Le dossier vient d’être modifié par quelqu’un d’autre. Rechargez la page.';

/** Fields searched by `?q=`: every word typed must match one of them. */
const SEARCH_FIELDS = ['reference', 'title', 'court', 'opposingParty'] as const;
const MAX_SEARCH_WORDS = 5;

const SORT_RULES: Record<CaseSort, SortRule> = {
  reference: { keys: (direction) => ({ reference: direction }) },
  title: { keys: (direction) => ({ title: direction }) },
  client: {
    stages: [
      { $lookup: { from: 'clients', localField: 'client', foreignField: '_id', as: 'sortClient' } },
      { $unwind: { path: '$sortClient', preserveNullAndEmptyArrays: true } },
      { $set: { sortName: clientNameExpression('sortClient.') } },
    ],
    keys: (direction) => ({ sortName: direction }),
  },
  // The earliest deadline still to do, as shown in the list. Cases without one come last, both ways.
  nextDeadline: {
    stages: [
      {
        $set: {
          pendingDeadlines: {
            $filter: { input: '$deadlines', as: 'deadline', cond: { $ne: ['$$deadline.done', true] } },
          },
        },
      },
      { $set: { nextDueDate: { $min: '$pendingDeadlines.dueDate' } } },
      { $set: { noDeadline: { $lte: ['$nextDueDate', null] } } },
    ],
    keys: (direction) => ({ noDeadline: 1, nextDueDate: direction }),
  },
};

/** An aggregation expression: the day a case was opened, in UTC like every day of the app. */
const DAY_OF_CREATION = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } };

type PopulatedUser = { _id: Types.ObjectId; name: string; isActive: boolean };
type PopulatedClient = {
  _id: Types.ObjectId;
  type: ClientType;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  status: ClientStatus;
};
type PopulatedPaths = {
  client: PopulatedClient | null;
  assignedLawyers: PopulatedUser[];
  assignedAssistants: PopulatedUser[];
  createdBy: { _id: Types.ObjectId; name: string } | null;
};
type PopulatedCase = Omit<CaseDocument, keyof PopulatedPaths> & PopulatedPaths;

// Names for the client, assignees and creator, in one query each.
const POPULATE: PopulateOptions[] = [
  { path: 'client', select: 'type firstName lastName companyName status' },
  { path: 'assignedLawyers', select: 'name isActive' },
  { path: 'assignedAssistants', select: 'name isActive' },
  { path: 'createdBy', select: 'name' },
];

@Injectable()
export class CasesService {
  constructor(
    @InjectModel(Case.name) private readonly caseModel: Model<Case>,
    @InjectModel(Counter.name) private readonly counterModel: Model<Counter>,
    private readonly caseAccess: CaseAccessService,
    private readonly clientsService: ClientsService,
    private readonly usersService: UsersService,
    private readonly activityService: ActivityService,
    private readonly authorization: AuthorizationService,
  ) {}

  /** Only the cases the user can see; the request's filters are added to that rule, never replace it. */
  async list(
    actor: AuthUser,
    query: ListCasesQueryDto,
  ): Promise<Paginated<CaseListItem>> {
    const { page, limit, q, sort, status, client, type, lawyer, overdue, openedFrom, openedTo } = query;
    const conditions: QueryFilter<Case>[] = [this.caseAccess.caseFilter(actor)];
    if (status === 'ONGOING') conditions.push({ status: { $in: ONGOING_STATUSES } });
    else if (status !== 'ALL') conditions.push({ status });
    if (client) conditions.push({ client: new Types.ObjectId(client) });
    if (type) conditions.push({ type });
    if (lawyer) conditions.push({ assignedLawyers: new Types.ObjectId(lawyer) });
    if (overdue) {
      const today = startOfDay(todayDay());
      conditions.push({ deadlines: { $elemMatch: { done: false, dueDate: { $lt: today } } } });
    }
    if (openedFrom) conditions.push({ createdAt: { $gte: startOfDay(openedFrom) } });
    if (openedTo) conditions.push({ createdAt: { $lt: startOfDay(addDays(openedTo, 1)) } });

    const words = (q ?? '').split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_WORDS);
    for (const word of words) {
      conditions.push({
        $or: SEARCH_FIELDS.map((field) => ({
          [field]: { $regex: escapeRegex(word), $options: 'i' },
        })),
      });
    }

    const filter: QueryFilter<Case> = { $and: conditions };
    const [cases, total] = await Promise.all([
      sort
        ? this.sortedPage(filter, sort, page, limit)
        : this.caseModel
            .find(filter)
            .sort({ updatedAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate<PopulatedPaths>(POPULATE),
      this.caseModel.countDocuments(filter),
    ]);
    return { data: cases.map(toListItem), total, page, limit };
  }

  /** `filter` already holds the access rule, so these are only cases the user can see. */
  private async sortedPage(filter: QueryFilter<Case>, sort: Sort<CaseSort>, page: number, limit: number) {
    const { field, direction } = parseSort(sort, CASE_SORTS);
    const ids = await sortedPageIds(this.caseModel, filter, SORT_RULES[field], { direction, page, limit });
    const cases = await this.caseModel.find({ _id: { $in: ids } }).populate<PopulatedPaths>(POPULATE);
    return inOrderOf(ids, cases);
  }

  /** Counts for the dashboard, on the cases the user can see (0 included); opened since `since`. */
  async figures(actor: AuthUser, since: Date): Promise<CaseFigures> {
    const [result] = await this.caseModel.aggregate<{
      byStatus: { _id: CaseStatus; count: number }[];
      byType: { _id: CaseType; count: number }[];
      opened: { _id: string; count: number }[];
    }>([
      { $match: this.caseAccess.caseFilter(actor) },
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          byType: [
            { $match: { status: { $in: ONGOING_STATUSES } } },
            { $group: { _id: '$type', count: { $sum: 1 } } },
          ],
          opened: [
            { $match: { createdAt: { $gte: since } } },
            { $group: { _id: DAY_OF_CREATION, count: { $sum: 1 } } },
          ],
        },
      },
    ]);

    const byStatus = { OPEN: 0, IN_PROGRESS: 0, AWAITING_HEARING: 0, CLOSED: 0, ARCHIVED: 0 };
    for (const { _id, count } of result?.byStatus ?? []) byStatus[_id] = count;
    const ongoingByType = {
      CIVIL: 0,
      COMMERCIAL: 0,
      PENAL: 0,
      FAMILY: 0,
      LABOR: 0,
      ADMINISTRATIVE: 0,
      OTHER: 0,
    };
    for (const { _id, count } of result?.byType ?? []) ongoingByType[_id] = count;
    const openedByDay = (result?.opened ?? []).map(({ _id, count }) => ({ day: _id, count }));
    return { byStatus, ongoingByType, openedByDay };
  }

  /**
   * Ongoing cases per lawyer, busiest first. Active lawyers without a case are listed too (who can
   * take the next one?). For admins only: the caller checks DashboardPolicy.viewWorkload.
   */
  async workloadByLawyer(actor: AuthUser): Promise<LawyerWorkload[]> {
    const [groups, assignable] = await Promise.all([
      this.caseModel.aggregate<{ _id: Types.ObjectId; count: number }>([
        {
          $match: {
            $and: [this.caseAccess.caseFilter(actor), { status: { $in: ONGOING_STATUSES } }],
          },
        },
        { $unwind: '$assignedLawyers' },
        { $group: { _id: '$assignedLawyers', count: { $sum: 1 } } },
      ]),
      this.usersService.listAssignable(),
    ]);
    const counts = new Map(groups.map(({ _id, count }) => [_id.toString(), count]));
    const assigned = await this.usersService.findByIds([...counts.keys()]);
    const workload = assigned.map(({ id, name, isActive }) => ({
      id,
      name,
      isActive,
      count: counts.get(id) ?? 0,
    }));
    for (const { id, name, role } of assignable) {
      if (role === 'LAWYER' && !counts.has(id)) workload.push({ id, name, isActive: true, count: 0 });
    }
    return workload.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'));
  }

  /** 404 when the case doesn't exist or the user isn't allowed to see it. */
  async findOne(actor: AuthUser, id: string): Promise<CaseView> {
    const found = await this.caseModel
      .findOne({ $and: [{ _id: id }, this.caseAccess.caseFilter(actor)] })
      .populate<PopulatedPaths>(POPULATE);
    if (!found) throw new NotFoundException(CASE_NOT_FOUND);
    return this.toView(actor, found);
  }

  async create(actor: AuthUser, dto: CreateCaseDto): Promise<CaseView> {
    const client = await this.clientsService.findById(dto.client);
    if (client.status === 'ARCHIVED') throw new BadRequestException(CLIENT_ARCHIVED);

    // A lawyer who opens a case is always on it, so they never lose access to it.
    const lawyers = [
      ...new Set([...(dto.assignedLawyers ?? []), ...(actor.role === 'LAWYER' ? [actor.id] : [])]),
    ];
    const assistants = dto.assignedAssistants ?? [];
    await this.checkAssignees(lawyers, assistants, [...lawyers, ...assistants]);

    const values: Partial<Record<CaseTextField, string>> = {};
    for (const field of CASE_TEXT_FIELDS) {
      const value = dto[field];
      if (value !== undefined) values[field] = value;
    }
    const reference = await this.nextReference();
    const created = await this.caseModel.create({
      reference,
      title: dto.title,
      type: dto.type,
      ...values,
      client: dto.client,
      assignedLawyers: lawyers,
      assignedAssistants: assistants,
      createdBy: actor.id,
    });

    const id = created._id.toString();
    await this.activityService.log({
      entityType: 'CASE',
      entityId: id,
      clientId: dto.client,
      caseId: id,
      action: 'CASE_OPENED',
      userId: actor.id,
      details: { label: reference },
    });
    return this.findOne(actor, id);
  }

  /**
   * Changes only the fields sent (`null` clears a text field). Admin or an assigned lawyer;
   * archived cases are read-only; a lawyer can't take themselves off the case.
   */
  async update(actor: AuthUser, id: string, dto: UpdateCaseDto): Promise<CaseView> {
    const current = await this.caseAccess.findAccessible(actor, id); // 404 first
    await this.authorization.authorize(CasePolicy, 'edit', actor, assignmentOfDocument(current)); // then 403
    if (current.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);

    const changed: string[] = [];
    const $set: { title?: string; type?: CaseType } & Partial<Record<CaseTextField, string>> & {
        assignedLawyers?: string[];
        assignedAssistants?: string[];
      } = {};
    const $unset: Partial<Record<CaseTextField, 1>> = {};

    if (dto.title !== undefined && dto.title !== current.title) {
      changed.push('title');
      $set.title = dto.title;
    }
    if (dto.type !== undefined && dto.type !== current.type) {
      changed.push('type');
      $set.type = dto.type;
    }
    for (const field of CASE_TEXT_FIELDS) {
      const sent = dto[field];
      if (sent === undefined) continue;
      const before = current[field] ?? undefined;
      const after = sent ?? undefined;
      if (before === after) continue;
      changed.push(field);
      if (after === undefined) $unset[field] = 1;
      else $set[field] = after;
    }

    // Assignees: the merged lists are checked; only people added now must be active.
    const currentLawyers = current.assignedLawyers.map((userId) => userId.toString());
    const currentAssistants = current.assignedAssistants.map((userId) => userId.toString());
    const lawyers = dto.assignedLawyers ?? currentLawyers;
    const assistants = dto.assignedAssistants ?? currentAssistants;
    const lawyersChanged = !sameIds(lawyers, currentLawyers);
    const assistantsChanged = !sameIds(assistants, currentAssistants);
    if (lawyersChanged || assistantsChanged) {
      if (
        actor.role === 'LAWYER' &&
        currentLawyers.includes(actor.id) &&
        !lawyers.includes(actor.id)
      ) {
        throw new BadRequestException(CANT_REMOVE_SELF);
      }
      const added = [
        ...lawyers.filter((userId) => !currentLawyers.includes(userId)),
        ...assistants.filter((userId) => !currentAssistants.includes(userId)),
      ];
      await this.checkAssignees(lawyers, assistants, added);
      if (lawyersChanged) {
        changed.push('assignedLawyers');
        $set.assignedLawyers = lawyers;
      }
      if (assistantsChanged) {
        changed.push('assignedAssistants');
        $set.assignedAssistants = assistants;
      }
    }
    if (changed.length === 0) return this.findOne(actor, id);

    // The status condition guards against an archive landing between the read and this write.
    const updated = await this.caseModel.findOneAndUpdate(
      { _id: id, status: { $ne: 'ARCHIVED' } },
      {
        ...(Object.keys($set).length > 0 && { $set }),
        ...(Object.keys($unset).length > 0 && { $unset }),
      },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updated) throw new BadRequestException(CASE_ARCHIVED);

    await this.logCase(actor, current, 'UPDATED', { fields: changed });
    return this.findOne(actor, id);
  }

  /** OPEN / IN_PROGRESS / AWAITING_HEARING / CLOSED. Admin or an assigned lawyer. */
  async changeStatus(actor: AuthUser, id: string, status: SettableStatus): Promise<CaseView> {
    const current = await this.caseAccess.findAccessible(actor, id);
    await this.authorization.authorize(
      CasePolicy,
      'changeStatus',
      actor,
      assignmentOfDocument(current),
    );
    if (current.status === 'ARCHIVED') throw new BadRequestException(CASE_ARCHIVED);
    if (current.status === status) return this.findOne(actor, id);

    // Only if the status is still the one we read: no lost change, no wrong "from" in the history.
    const updated = await this.caseModel.findOneAndUpdate(
      { _id: id, status: current.status },
      { status },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ConflictException(CHANGED_MEANWHILE);

    await this.logCase(actor, current, 'STATUS_CHANGED', { from: current.status, to: status });
    return this.findOne(actor, id);
  }

  /** Read-only until restored; remembers the status to restore. Safe to call twice. */
  async archive(actor: AuthUser, id: string): Promise<CaseView> {
    const current = await this.caseAccess.findAccessible(actor, id);
    await this.authorization.authorize(
      CasePolicy,
      'changeStatus',
      actor,
      assignmentOfDocument(current),
    );
    if (current.status === 'ARCHIVED') return this.findOne(actor, id);

    const updated = await this.caseModel.findOneAndUpdate(
      { _id: id, status: current.status },
      { status: 'ARCHIVED', previousStatus: current.status },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ConflictException(CHANGED_MEANWHILE);

    await this.logCase(actor, current, 'ARCHIVED');
    return this.findOne(actor, id);
  }

  /** Back to the status it had before archiving (OPEN if unknown). Safe to call twice. */
  async unarchive(actor: AuthUser, id: string): Promise<CaseView> {
    const current = await this.caseAccess.findAccessible(actor, id);
    await this.authorization.authorize(
      CasePolicy,
      'changeStatus',
      actor,
      assignmentOfDocument(current),
    );
    if (current.status !== 'ARCHIVED') return this.findOne(actor, id);

    const restored: CaseStatus = current.previousStatus ?? 'OPEN';
    const updated = await this.caseModel.findOneAndUpdate(
      { _id: id, status: 'ARCHIVED' },
      { $set: { status: restored }, $unset: { previousStatus: 1 } },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ConflictException(CHANGED_MEANWHILE);

    await this.logCase(actor, current, 'UNARCHIVED', { to: restored });
    return this.findOne(actor, id);
  }

  /** A history entry on the case's client timeline, labelled with the case reference. */
  private logCase(
    actor: AuthUser,
    kase: CaseDocument,
    action: 'UPDATED' | 'STATUS_CHANGED' | 'ARCHIVED' | 'UNARCHIVED',
    details: { fields?: string[]; from?: string; to?: string } = {},
  ): Promise<void> {
    const id = kase._id.toString();
    return this.activityService.log({
      entityType: 'CASE',
      entityId: id,
      clientId: kase.client.toString(),
      caseId: id,
      action,
      userId: actor.id,
      details: { ...details, label: kase.reference },
    });
  }

  /**
   * Lawyers must be LAWYER or ADMIN accounts and assistants ASSISTANT accounts;
   * `mustBeActive` lists the ids being added now (someone deactivated later may stay assigned).
   */
  private async checkAssignees(
    lawyers: string[],
    assistants: string[],
    mustBeActive: string[],
  ): Promise<void> {
    if (lawyers.length === 0) throw new BadRequestException(NO_LAWYER);
    const users = await this.usersService.findByIds([...lawyers, ...assistants]);
    const byId = new Map(users.map((user) => [user.id, user]));

    for (const id of lawyers) {
      const role = byId.get(id)?.role;
      if (role !== 'LAWYER' && role !== 'ADMIN') throw new BadRequestException(BAD_LAWYER);
    }
    for (const id of assistants) {
      if (byId.get(id)?.role !== 'ASSISTANT') throw new BadRequestException(BAD_ASSISTANT);
    }
    for (const id of mustBeActive) {
      if (!byId.get(id)?.isActive) throw new BadRequestException(INACTIVE_ASSIGNEE);
    }
  }

  /** DOS-<year>-<number>, numbered from 0001 each year; atomic, so two creations never collide. */
  private async nextReference(): Promise<string> {
    const year = new Date().getUTCFullYear();
    const counter = await this.counterModel.findOneAndUpdate(
      { _id: `case-${year}` },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' },
    );
    if (!counter) throw new Error('Case counter upsert returned nothing');
    return `DOS-${year}-${String(counter.seq).padStart(4, '0')}`;
  }

  private async toView(actor: AuthUser, found: PopulatedCase): Promise<CaseView> {
    const assignment = assignmentOf(found);
    const [edit, changeStatus, manageDeadlines, manageDocuments, manageEvents] = await Promise.all([
      this.authorization.can(CasePolicy, 'edit', actor, assignment),
      this.authorization.can(CasePolicy, 'changeStatus', actor, assignment),
      this.authorization.can(CasePolicy, 'manageDeadlines', actor, assignment),
      this.authorization.can(CasePolicy, 'manageDocuments', actor, assignment),
      this.authorization.can(CasePolicy, 'manageEvents', actor, assignment),
    ]);
    return {
      ...toListItem(found),
      ...(found.description && { description: found.description }),
      createdBy: found.createdBy
        ? { id: found.createdBy._id.toString(), name: found.createdBy.name }
        : null,
      deadlines: sortedDeadlines(found.deadlines).map(toDeadlineView),
      permissions: { edit, changeStatus, manageDeadlines, manageDocuments, manageEvents },
    };
  }
}

/** Same members, in any order. */
function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function assignmentOfDocument(kase: CaseDocument): CaseAssignment {
  return {
    assignedLawyers: kase.assignedLawyers.map((userId) => userId.toString()),
    assignedAssistants: kase.assignedAssistants.map((userId) => userId.toString()),
  };
}

function assignmentOf(found: PopulatedCase): CaseAssignment {
  return {
    assignedLawyers: found.assignedLawyers.map((user) => user._id.toString()),
    assignedAssistants: found.assignedAssistants.map((user) => user._id.toString()),
  };
}

function toAssignee(user: PopulatedUser): AssigneeView {
  return { id: user._id.toString(), name: user.name, isActive: user.isActive };
}

function toDeadlineView(deadline: DeadlineDocument): DeadlineView {
  return {
    id: deadline._id.toString(),
    title: deadline.title,
    dueDate: dateToDay(deadline.dueDate),
    done: deadline.done,
    ...(deadline.doneAt && { doneAt: deadline.doneAt }),
  };
}

/** By due day, then by creation (ObjectIds grow with time). */
function sortedDeadlines(deadlines: DeadlineDocument[]): DeadlineDocument[] {
  return [...deadlines].sort(
    (a, b) =>
      a.dueDate.getTime() - b.dueDate.getTime() || a._id.toString().localeCompare(b._id.toString()),
  );
}

function toListItem(found: PopulatedCase): CaseListItem {
  const today = todayDay();
  const pending = sortedDeadlines(found.deadlines).filter((deadline) => !deadline.done);
  const next = pending[0];
  return {
    id: found._id.toString(),
    reference: found.reference,
    title: found.title,
    type: found.type,
    status: found.status,
    ...(found.court && { court: found.court }),
    ...(found.opposingParty && { opposingParty: found.opposingParty }),
    client: found.client
      ? {
          id: found.client._id.toString(),
          displayName: clientDisplayName(found.client),
          status: found.client.status,
        }
      : null,
    assignedLawyers: found.assignedLawyers.map(toAssignee),
    assignedAssistants: found.assignedAssistants.map(toAssignee),
    overdueCount: pending.filter((deadline) => dateToDay(deadline.dueDate) < today).length,
    nextDeadline: next ? toDeadlineView(next) : null,
    createdAt: found.createdAt,
    updatedAt: found.updatedAt,
  };
}
