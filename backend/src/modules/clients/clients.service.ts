import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, QueryFilter } from 'mongoose';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { duplicateKeyField, escapeRegex, isDuplicateKeyError } from '../../common/utils/mongo.js';
import { phonePattern } from '../../common/utils/phone.js';
import {
  inOrderOf,
  parseSort,
  sortedPageIds,
  type Sort,
  type SortRule,
} from '../../common/utils/sorting.js';
import { CaseAccessService } from '../access/case-access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import type { ActivityEntry } from '../activity/activity.types.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { clientDisplayName, clientNameExpression } from './client-name.js';
import {
  CLIENT_TEXT_FIELDS,
  COMPANY_ONLY_FIELDS,
  PERSON_ONLY_FIELDS,
  type ClientTextField,
  type ClientValues,
  type ClientView,
} from './clients.types.js';
import type { CreateClientDto } from './dto/create-client.dto.js';
import {
  CLIENT_SORTS,
  type ClientSort,
  type ListClientsQueryDto,
} from './dto/list-clients-query.dto.js';
import type { UpdateClientDto } from './dto/update-client.dto.js';
import { Client, type ClientDocument } from './schemas/client.schema.js';

const NOT_FOUND = 'Client introuvable';
const ARCHIVED = 'Ce client est archivé. Restaurez-le pour le modifier.';
const PERSON_NAME_REQUIRED = 'Le prénom et le nom sont obligatoires pour une personne physique';
const COMPANY_NAME_REQUIRED = 'La raison sociale est obligatoire pour une personne morale';
const DUPLICATE_MESSAGES: Record<string, string> = {
  cin: 'Un client avec ce CIN existe déjà',
  ice: 'Un client avec cet ICE existe déjà',
};

/** Fields searched by `?q=`: every word typed must match one of them. */
const SEARCH_FIELDS: readonly ClientTextField[] = [
  'firstName',
  'lastName',
  'companyName',
  'email',
  'phone',
  'cin',
  'ice',
  'city',
];
const MAX_SEARCH_WORDS = 5;

const SORT_RULES: Record<ClientSort, SortRule> = {
  name: {
    stages: [{ $set: { sortName: clientNameExpression() } }],
    keys: (direction) => ({ sortName: direction }),
  },
  // Clients without a city come last, both ways.
  city: {
    stages: [{ $set: { noCity: { $lte: ['$city', null] } } }],
    keys: (direction) => ({ noCity: 1, city: direction }),
  },
  updatedAt: { keys: (direction) => ({ updatedAt: direction }) },
};

type PopulatedCreator = { _id: { toString(): string }; name: string } | null;

@Injectable()
export class ClientsService {
  constructor(
    @InjectModel(Client.name) private readonly clientModel: Model<Client>,
    private readonly activityService: ActivityService,
    private readonly caseAccess: CaseAccessService,
  ) {}

  async list(query: ListClientsQueryDto): Promise<Paginated<ClientView>> {
    const { page, limit, q, sort, status, type, cin, ice } = query;
    const filter: QueryFilter<Client> = {};
    if (status !== 'ALL') filter.status = status;
    if (type) filter.type = type;
    if (cin) filter.cin = cin;
    if (ice) filter.ice = ice;

    // "Ahmed Benali" and "Benali Ahmed" both match, though the name is in two fields.
    const words = (q ?? '').split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_WORDS);
    if (words.length > 0) {
      const byWords: QueryFilter<Client> = {
        $and: words.map((word) => ({
          $or: SEARCH_FIELDS.map((field) => ({
            [field]: { $regex: escapeRegex(word), $options: 'i' },
          })),
        })),
      };
      // "0612345678" also finds "+212 6 12 34 56 78".
      const phone = phonePattern(q ?? '');
      filter.$or = phone ? [byWords, { phone: { $regex: phone } }] : [byWords];
    }

    const [clients, total] = await Promise.all([
      sort
        ? this.sortedPage(filter, sort, page, limit)
        : this.clientModel
            .find(filter)
            .sort({ updatedAt: -1, _id: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .populate<{ createdBy: PopulatedCreator }>('createdBy', 'name'),
      this.clientModel.countDocuments(filter),
    ]);
    return { data: clients.map(toView), total, page, limit };
  }

  private async sortedPage(filter: QueryFilter<Client>, sort: Sort<ClientSort>, page: number, limit: number) {
    const { field, direction } = parseSort(sort, CLIENT_SORTS);
    const ids = await sortedPageIds(this.clientModel, filter, SORT_RULES[field], { direction, page, limit });
    const clients = await this.clientModel
      .find({ _id: { $in: ids } })
      .populate<{ createdBy: PopulatedCreator }>('createdBy', 'name');
    return inOrderOf(ids, clients);
  }

  async findById(id: string): Promise<ClientView> {
    const client = await this.clientModel
      .findById(id)
      .populate<{ createdBy: PopulatedCreator }>('createdBy', 'name');
    if (!client) throw new NotFoundException(NOT_FOUND);
    return toView(client);
  }

  async create(actor: AuthUser, dto: CreateClientDto): Promise<ClientView> {
    const values: ClientValues = { type: dto.type };
    for (const field of CLIENT_TEXT_FIELDS) {
      const value = dto[field];
      if (value !== undefined) values[field] = value;
    }
    applyTypeRules(values);

    const client = await this.saveOrConflict(() =>
      this.clientModel.create({ ...values, createdBy: actor.id }),
    );
    await this.activityService.log({
      entityType: 'CLIENT',
      entityId: client._id.toString(),
      clientId: client._id.toString(),
      action: 'CREATED',
      userId: actor.id,
    });
    return this.findById(client._id.toString());
  }

  /** Changes only the fields sent; `null` clears a field. Archived clients are read-only. */
  async update(actor: AuthUser, id: string, dto: UpdateClientDto): Promise<ClientView> {
    const current = await this.clientModel.findById(id);
    if (!current) throw new NotFoundException(NOT_FOUND);
    if (current.status === 'ARCHIVED') throw new BadRequestException(ARCHIVED);

    // Merge the request into the stored values, then re-check the type rules.
    const next: ClientValues = { type: dto.type ?? current.type };
    for (const field of CLIENT_TEXT_FIELDS) {
      const sent = dto[field];
      const value = sent === undefined ? current[field] : (sent ?? undefined);
      if (value !== undefined) next[field] = value;
    }
    applyTypeRules(next);

    // Compare old and new values (a missing field and undefined are the same).
    const changed: string[] = [];
    const $set: Partial<ClientValues> = {};
    const $unset: Partial<Record<ClientTextField, 1>> = {};
    if (next.type !== current.type) {
      changed.push('type');
      $set.type = next.type;
    }
    for (const field of CLIENT_TEXT_FIELDS) {
      const before = current[field] ?? undefined;
      const after = next[field];
      if (before === after) continue;
      changed.push(field);
      if (after === undefined) $unset[field] = 1;
      else $set[field] = after;
    }
    if (changed.length === 0) return this.findById(id);

    // The status condition guards against an archive landing between the read and this write.
    const updated = await this.saveOrConflict(() =>
      this.clientModel.findOneAndUpdate(
        { _id: id, status: 'ACTIVE' },
        {
          ...(Object.keys($set).length > 0 && { $set }),
          ...(Object.keys($unset).length > 0 && { $unset }),
        },
        { returnDocument: 'after', runValidators: true },
      ),
    );
    if (!updated) throw new BadRequestException(ARCHIVED);

    await this.activityService.log({
      entityType: 'CLIENT',
      entityId: id,
      clientId: id,
      action: 'UPDATED',
      userId: actor.id,
      details: { fields: changed },
    });
    return this.findById(id);
  }

  archive(actor: AuthUser, id: string): Promise<ClientView> {
    return this.setStatus(actor, id, 'ARCHIVED');
  }

  unarchive(actor: AuthUser, id: string): Promise<ClientView> {
    return this.setStatus(actor, id, 'ACTIVE');
  }

  /** The client's timeline, without entries about cases the reader can't access. */
  async history(
    actor: AuthUser,
    id: string,
    { page, limit }: PaginationQueryDto,
  ): Promise<Paginated<ActivityEntry>> {
    const exists = await this.clientModel.exists({ _id: id });
    if (!exists) throw new NotFoundException(NOT_FOUND);
    const accessibleCaseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    return this.activityService.listForClient(id, { page, limit }, accessibleCaseIds);
  }

  /** Safe to call twice: logs only when the status actually changes. */
  private async setStatus(
    actor: AuthUser,
    id: string,
    status: 'ACTIVE' | 'ARCHIVED',
  ): Promise<ClientView> {
    const changed = await this.clientModel.findOneAndUpdate(
      { _id: id, status: { $ne: status } },
      { status },
      { returnDocument: 'after' },
    );
    if (changed) {
      await this.activityService.log({
        entityType: 'CLIENT',
        entityId: id,
        clientId: id,
        action: status === 'ARCHIVED' ? 'ARCHIVED' : 'UNARCHIVED',
        userId: actor.id,
      });
    }
    // Also gives the 404 when the client doesn't exist.
    return this.findById(id);
  }

  /** Runs a write and turns a duplicate CIN/ICE into a French 409. */
  private async saveOrConflict<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        const field = duplicateKeyField(error);
        throw new ConflictException(
          (field && DUPLICATE_MESSAGES[field]) ?? 'Ce client existe déjà',
        );
      }
      throw error;
    }
  }
}

/**
 * PERSON needs a first and last name; COMPANY needs a company name.
 * Fields that don't apply to the type are removed (in place).
 */
function applyTypeRules(values: ClientValues): void {
  const notForThisType = values.type === 'PERSON' ? COMPANY_ONLY_FIELDS : PERSON_ONLY_FIELDS;
  for (const field of notForThisType) delete values[field];

  if (values.type === 'PERSON' && (!values.firstName || !values.lastName)) {
    throw new BadRequestException(PERSON_NAME_REQUIRED);
  }
  if (values.type === 'COMPANY' && !values.companyName) {
    throw new BadRequestException(COMPANY_NAME_REQUIRED);
  }
}

function toView(
  client: Omit<ClientDocument, 'createdBy'> & { createdBy: PopulatedCreator },
): ClientView {
  const values: Partial<Record<ClientTextField, string>> = {};
  for (const field of CLIENT_TEXT_FIELDS) {
    const value = client[field];
    if (value !== undefined && value !== null) values[field] = value;
  }
  return {
    id: client._id.toString(),
    type: client.type,
    ...values,
    status: client.status,
    displayName: clientDisplayName({ type: client.type, ...values }),
    createdBy: client.createdBy
      ? { id: client.createdBy._id.toString(), name: client.createdBy.name }
      : null,
    createdAt: client.createdAt,
    updatedAt: client.updatedAt,
  };
}
