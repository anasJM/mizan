import type { EventView } from '../calendar/events.types.js';
import type { CaseStatus, PendingDeadlines } from '../cases/cases.types.js';
import type { DocumentListItem, ProcessingStatus } from '../documents/documents.types.js';

export const MAX_EVENTS = 6;
export const MAX_DEADLINES_SHOWN = 8;
export const MAX_DOCUMENTS = 5;
/** Deadlines due within this many days (overdue ones are always included). */
export const DEADLINE_DAYS = 30;

/** Figures for the whole firm: admins only. */
export type DashboardStats = {
  casesByStatus: Record<CaseStatus, number>;
  documentsByStatus: Record<ProcessingStatus, number>;
  activeClients: number;
};

/** `GET /dashboard`: what the signed-in user has to look at, from the cases they can see. */
export type DashboardView = {
  /** The next hearings and meetings, from the start of today, however far away. */
  events: EventView[];
  deadlines: PendingDeadlines;
  recentDocuments: DocumentListItem[];
  /** Left out (not null) for everyone but admins. */
  stats?: DashboardStats;
};
