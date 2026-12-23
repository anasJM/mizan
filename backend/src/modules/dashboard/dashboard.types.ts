import type { ActivityEntry } from '../activity/activity.types.js';
import type { EventView } from '../calendar/events.types.js';
import type {
  CaseStatus,
  CaseType,
  LawyerWorkload,
  PendingDeadlines,
} from '../cases/cases.types.js';
import type { PendingDocuments } from '../documents/documents.types.js';
import type { DashboardPeriod, DayRange } from './dashboard-periods.js';

export const MAX_EVENTS = 20;
export const MAX_DEADLINES_SHOWN = 8;
export const MAX_ACTIVITY = 8;
export const MAX_PENDING_DOCUMENTS = 5;
/** Deadlines due within this many days (overdue ones are always included). */
export const DEADLINE_DAYS = 7;
/** Weeks on the "deadlines" chart, the current one included. */
export const DEADLINE_WEEKS = 4;

/** The four figures at the top, each with what it is compared to. */
export type DashboardKpis = {
  /** Ongoing cases now. Past totals aren't stored, so the trend is about cases opened. */
  activeCases: { value: number; opened: number; openedPrevious: number };
  /** Monday to Sunday, compared to last week whatever the period. */
  hearingsThisWeek: { value: number; previous: number };
  /** `previous`: overdue on the first day of the period, in the cases still ongoing. */
  overdueDeadlines: { value: number; previous: number; caseCount: number };
  /** Analysed by the AI during the period. */
  analyzedDocuments: { value: number; previous: number };
};

export type DashboardCharts = {
  casesByStatus: Record<CaseStatus, number>;
  /** Ongoing cases only. */
  casesByType: Record<CaseType, number>;
  newCases: { unit: 'WEEK' | 'MONTH'; buckets: (DayRange & { count: number })[] };
  deadlineWeeks: (DayRange & { todo: number; done: number })[];
  /** Left out (not null) for everyone but admins. */
  lawyerWorkload?: LawyerWorkload[];
};

/** `GET /dashboard`: everything is counted on the cases the signed-in user can see. */
export type DashboardView = {
  period: DashboardPeriod;
  /** The period's days, to link to the matching lists. */
  range: DayRange;
  kpis: DashboardKpis;
  agenda: {
    /** Hearings and meetings of today and tomorrow. */
    items: EventView[];
    /** There are more than `MAX_EVENTS`. */
    hasMore: boolean;
    /** The first one after tomorrow, to show when `items` is empty. */
    next: EventView | null;
  };
  /** Overdue, or due within `DEADLINE_DAYS` days. */
  deadlines: PendingDeadlines;
  charts: DashboardCharts;
  activity: ActivityEntry[];
  /** Waiting for the AI, or being read. */
  pendingDocuments: PendingDocuments;
};
