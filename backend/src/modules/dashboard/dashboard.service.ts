import { Injectable } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { CaseAccessService } from '../access/case-access.service.js';
import { ActivityService } from '../activity/activity.service.js';
import type { ActivityEntry } from '../activity/activity.types.js';
import { EventsService } from '../calendar/events.service.js';
import { CaseDeadlinesService } from '../cases/case-deadlines.service.js';
import { CasesService } from '../cases/cases.service.js';
import { ONGOING_STATUSES } from '../cases/cases.types.js';
import { addDays, startOfDay, todayDay } from '../cases/deadline-dates.js';
import { DocumentsService } from '../documents/documents.service.js';
import type { AuthUser } from '../users/users.types.js';
import {
  mondayOf,
  newCaseBuckets,
  periodRanges,
  sumBetween,
  weeksFrom,
  type DashboardPeriod,
  type DayRange,
} from './dashboard-periods.js';
import { DashboardPolicy } from './dashboard.policy.js';
import {
  DEADLINE_DAYS,
  DEADLINE_WEEKS,
  MAX_ACTIVITY,
  MAX_DEADLINES_SHOWN,
  MAX_EVENTS,
  MAX_PENDING_DOCUMENTS,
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
    private readonly activityService: ActivityService,
    private readonly caseAccess: CaseAccessService,
    private readonly authorization: AuthorizationService,
  ) {}

  async overview(actor: AuthUser, period: DashboardPeriod): Promise<DashboardView> {
    const today = todayDay();
    const monday = mondayOf(today);
    const { current, previous } = periodRanges(period, today);
    const buckets = newCaseBuckets(period, today);
    const weeks = weeksFrom(monday, DEADLINE_WEEKS);
    const canViewWorkload = await this.authorization.can(DashboardPolicy, 'viewWorkload', actor);

    const [
      cases,
      deadlines,
      deadlineFigures,
      upcoming,
      hearings,
      hearingsLastWeek,
      analyzed,
      analyzedBefore,
      pendingDocuments,
      activity,
      lawyerWorkload,
    ] = await Promise.all([
      // Far enough back for the chart too: its first bar always starts after the previous period does.
      this.casesService.figures(actor, startOfDay(previous.from)),
      this.deadlinesService.pending(actor, DEADLINE_DAYS, MAX_DEADLINES_SHOWN),
      this.deadlinesService.figures(actor, {
        overdueOn: startOfDay(current.from),
        ...instants({ from: monday, to: weeks.at(-1)!.to }),
      }),
      this.eventsService.upcoming(actor, MAX_EVENTS + 1),
      this.eventsService.countHearings(actor, instants({ from: monday, to: addDays(monday, 6) })),
      this.eventsService.countHearings(
        actor,
        instants({ from: addDays(monday, -7), to: addDays(monday, -1) }),
      ),
      this.documentsService.countAnalyzed(actor, instants(current)),
      this.documentsService.countAnalyzed(actor, instants(previous)),
      this.documentsService.pendingAnalysis(actor, MAX_PENDING_DOCUMENTS),
      this.recentActivity(actor),
      canViewWorkload ? this.casesService.workloadByLawyer(actor) : undefined,
    ]);

    const afterTomorrow = startOfDay(addDays(today, 2));
    const soon = upcoming.filter(({ start }) => start < afterTomorrow);

    return {
      period,
      range: current,
      kpis: {
        activeCases: {
          value: ONGOING_STATUSES.reduce((sum, status) => sum + cases.byStatus[status], 0),
          opened: sumBetween(cases.openedByDay, current),
          openedPrevious: sumBetween(cases.openedByDay, previous),
        },
        hearingsThisWeek: { value: hearings, previous: hearingsLastWeek },
        overdueDeadlines: {
          value: deadlines.overdueCount,
          previous: deadlineFigures.overdueBefore,
          caseCount: deadlines.overdueCaseCount,
        },
        analyzedDocuments: { value: analyzed, previous: analyzedBefore },
      },
      agenda: {
        items: soon.slice(0, MAX_EVENTS),
        hasMore: soon.length > MAX_EVENTS,
        next: upcoming.find(({ start }) => start >= afterTomorrow) ?? null,
      },
      deadlines,
      charts: {
        casesByStatus: cases.byStatus,
        casesByType: cases.ongoingByType,
        newCases: {
          unit: period === '12m' ? 'MONTH' : 'WEEK',
          buckets: buckets.map((bucket) => ({
            ...bucket,
            count: sumBetween(cases.openedByDay, bucket),
          })),
        },
        deadlineWeeks: weeks.map((week) => ({
          ...week,
          todo: sumBetween(deadlineFigures.todoByDay, week),
          done: sumBetween(deadlineFigures.doneByDay, week),
        })),
        ...(lawyerWorkload && { lawyerWorkload }),
      },
      activity,
      pendingDocuments,
    };
  }

  /** The same rule as a client's history: no entry about a case the user can't open. */
  private async recentActivity(actor: AuthUser): Promise<ActivityEntry[]> {
    const caseIds = await this.caseAccess.getAccessibleCaseIds(actor);
    return this.activityService.listRecent(caseIds, MAX_ACTIVITY);
  }
}

/** Two days, both included → instants, the end excluded. */
function instants({ from, to }: DayRange): { from: Date; to: Date } {
  return { from: startOfDay(from), to: startOfDay(addDays(to, 1)) };
}
