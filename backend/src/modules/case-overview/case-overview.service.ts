import { Injectable } from '@nestjs/common';
import { CaseAccessService } from '../access/case-access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { EventsService } from '../calendar/events.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import type { AuthUser } from '../users/users.types.js';
import {
  OVERVIEW_ACTIVITY,
  OVERVIEW_DOCUMENTS,
  OVERVIEW_EVENTS,
  type CaseOverview,
} from './case-overview.types.js';

/** Reads through the services of each feature, in one request instead of three for the page. */
@Injectable()
export class CaseOverviewService {
  constructor(
    private readonly caseAccess: CaseAccessService,
    private readonly eventsService: EventsService,
    private readonly documentsService: DocumentsService,
    private readonly activityService: ActivityService,
  ) {}

  /** 404 when the case isn't the user's. Readable on an archived case too. */
  async read(actor: AuthUser, caseId: string): Promise<CaseOverview> {
    // First and alone: ActivityService trusts its caller for the access to the case.
    await this.caseAccess.findAccessible(actor, caseId);
    const [agenda, documents, activity] = await Promise.all([
      this.eventsService.upcomingForCase(actor, caseId, OVERVIEW_EVENTS),
      this.documentsService.list(actor, { case: caseId, page: 1, limit: OVERVIEW_DOCUMENTS }),
      this.activityService.listForCase(caseId, OVERVIEW_ACTIVITY),
    ]);
    return {
      nextHearing: agenda.nextHearing,
      upcomingEvents: agenda.events,
      recentDocuments: documents.data,
      activity,
      counts: { documents: documents.total, upcomingEvents: agenda.total },
    };
  }
}
