import { Injectable } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { EventsService } from '../calendar/events.service.js';
import { CaseDeadlinesService } from '../cases/case-deadlines.service.js';
import { CasesService } from '../cases/cases.service.js';
import { ClientsService } from '../clients/clients.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import type { AuthUser } from '../users/users.types.js';
import { DashboardPolicy } from './dashboard.policy.js';
import {
  DEADLINE_DAYS,
  MAX_DEADLINES_SHOWN,
  MAX_DOCUMENTS,
  MAX_EVENTS,
  type DashboardStats,
  type DashboardView,
} from './dashboard.types.js';

/** Puts the dashboard together. No query here: each feature service applies its own access rule. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly eventsService: EventsService,
    private readonly deadlinesService: CaseDeadlinesService,
    private readonly documentsService: DocumentsService,
    private readonly casesService: CasesService,
    private readonly clientsService: ClientsService,
    private readonly authorization: AuthorizationService,
  ) {}

  async overview(actor: AuthUser): Promise<DashboardView> {
    const canViewStats = await this.authorization.can(DashboardPolicy, 'viewStats', actor);
    const [events, deadlines, documents, stats] = await Promise.all([
      this.eventsService.upcoming(actor, MAX_EVENTS),
      this.deadlinesService.pending(actor, DEADLINE_DAYS, MAX_DEADLINES_SHOWN),
      this.documentsService.list(actor, { page: 1, limit: MAX_DOCUMENTS }),
      canViewStats ? this.stats(actor) : undefined,
    ]);
    return { events, deadlines, recentDocuments: documents.data, ...(stats && { stats }) };
  }

  private async stats(actor: AuthUser): Promise<DashboardStats> {
    const [casesByStatus, documentsByStatus, activeClients] = await Promise.all([
      this.casesService.countByStatus(actor),
      this.documentsService.countByStatus(actor),
      this.clientsService.countActive(),
    ]);
    return { casesByStatus, documentsByStatus, activeClients };
  }
}
