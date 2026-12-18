import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AuthorizationService } from '@nestjs/authorization';
import { Types, type Model, type PopulateOptions, type QueryFilter } from 'mongoose';
import { escapeRegex } from '../../common/utils/mongo.js';
import { CASE_NOT_FOUND, CaseAccessService } from '../access/case-access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { clientDisplayName } from '../clients/client-name.js';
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
  type CaseListItem,
  type CaseTextField,
  type CaseView,
} from './cases.types.js';
import type { CreateCaseDto } from './dto/create-case.dto.js';
import type { ListCasesQueryDto } from './dto/list-cases-query.dto.js';
import { Case, type CaseDocument } from './schemas/case.schema.js';
import { Counter } from './schemas/counter.schema.js';

const CLIENT_ARCHIVED = 'Ce client est archivé : restaurez-le avant de lui ouvrir un dossier';
const NO_LAWYER = 'Assignez au moins un avocat au dossier';
const BAD_LAWYER = 'Les avocats assignés doivent être des comptes Avocat ou Administrateur';
const BAD_ASSISTANT = 'Les assistants assignés doivent être des comptes Assistant';
const INACTIVE_ASSIGNEE = 'Un compte désactivé ne peut pas être assigné à un dossier';

/** Fields searched by `?q=`: every word typed must match one of them. */
const SEARCH_FIELDS = ['reference', 'title', 'court', 'opposingParty'] as const;
const MAX_SEARCH_WORDS = 5;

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
    { page, limit, q, status, client, type }: ListCasesQueryDto,
  ): Promise<Paginated<CaseListItem>> {
    const conditions: QueryFilter<Case>[] = [this.caseAccess.caseFilter(actor)];
    if (status === 'ONGOING') conditions.push({ status: { $in: ONGOING_STATUSES } });
    else if (status !== 'ALL') conditions.push({ status });
    if (client) conditions.push({ client: new Types.ObjectId(client) });
    if (type) conditions.push({ type });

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
      this.caseModel
        .find(filter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate<PopulatedPaths>(POPULATE),
      this.caseModel.countDocuments(filter),
    ]);
    return { data: cases.map(toListItem), total, page, limit };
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
    const [edit, changeStatus, manageDeadlines] = await Promise.all([
      this.authorization.can(CasePolicy, 'edit', actor, assignment),
      this.authorization.can(CasePolicy, 'changeStatus', actor, assignment),
      this.authorization.can(CasePolicy, 'manageDeadlines', actor, assignment),
    ]);
    return {
      ...toListItem(found),
      ...(found.description && { description: found.description }),
      createdBy: found.createdBy
        ? { id: found.createdBy._id.toString(), name: found.createdBy.name }
        : null,
      permissions: { edit, changeStatus, manageDeadlines },
    };
  }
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

function toListItem(found: PopulatedCase): CaseListItem {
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
    createdAt: found.createdAt,
    updatedAt: found.updatedAt,
  };
}
