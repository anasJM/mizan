import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model, type QueryFilter } from 'mongoose';
import { Case, type CaseDocument } from '../cases/schemas/case.schema.js';
import type { AuthUser } from '../users/users.types.js';

export const CASE_NOT_FOUND = 'Dossier introuvable';

/**
 * The one place that decides which cases a user can see: an admin sees all,
 * lawyers and assistants only the cases they are assigned to. Every query on
 * cases, documents, deadlines, events, search and AI results goes through it.
 */
@Injectable()
export class CaseAccessService {
  constructor(@InjectModel(Case.name) private readonly caseModel: Model<Case>) {}

  /** The access rule as a filter on the `cases` collection (`{}` for an admin). */
  caseFilter(user: AuthUser): QueryFilter<Case> {
    if (user.role === 'ADMIN') return {};
    const userId = new Types.ObjectId(user.id);
    return {
      $or: [{ assignedLawyers: userId }, { assignedAssistants: userId }],
    };
  }

  /** IDs of every case the user can see (all of them for an admin). */
  async getAccessibleCaseIds(user: AuthUser): Promise<string[]> {
    const cases = await this.caseModel.find(this.caseFilter(user)).select('_id').lean();
    return cases.map((found) => found._id.toString());
  }

  /**
   * The case, if the user can see it. Otherwise 404, the same answer as for a
   * case that doesn't exist, so nobody can find out which cases exist.
   */
  async findAccessible(user: AuthUser, caseId: string): Promise<CaseDocument> {
    const found = await this.caseModel.findOne({
      $and: [{ _id: caseId }, this.caseFilter(user)],
    });
    if (!found) throw new NotFoundException(CASE_NOT_FOUND);
    return found;
  }
}
