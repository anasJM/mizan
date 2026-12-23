import type { ClientStatus } from '../clients/clients.types.js';

export const CASE_TYPES = [
  'CIVIL',
  'COMMERCIAL',
  'PENAL',
  'FAMILY',
  'LABOR',
  'ADMINISTRATIVE',
  'OTHER',
] as const;
export type CaseType = (typeof CASE_TYPES)[number];

export const CASE_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'AWAITING_HEARING',
  'CLOSED',
  'ARCHIVED',
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

/** Statuses set with PATCH /cases/:id/status; ARCHIVED only through archive/unarchive. */
export const SETTABLE_STATUSES = ['OPEN', 'IN_PROGRESS', 'AWAITING_HEARING', 'CLOSED'] as const;
export type SettableStatus = (typeof SETTABLE_STATUSES)[number];

/** Statuses of a case still being worked on (the list's default filter). */
export const ONGOING_STATUSES: readonly CaseStatus[] = ['OPEN', 'IN_PROGRESS', 'AWAITING_HEARING'];

/** `?status=` on the list: one status, the ongoing ones, or all. */
export const CASE_STATUS_FILTERS = [...CASE_STATUSES, 'ONGOING', 'ALL'] as const;
export type CaseStatusFilter = (typeof CASE_STATUS_FILTERS)[number];

/** The optional text fields a user can fill in, change or clear. */
export const CASE_TEXT_FIELDS = ['description', 'court', 'opposingParty'] as const;
export type CaseTextField = (typeof CASE_TEXT_FIELDS)[number];

/** Who is assigned to a case: what CasePolicy needs to decide. */
export type CaseAssignment = {
  assignedLawyers: string[];
  assignedAssistants: string[];
};

export type AssigneeView = { id: string; name: string; isActive: boolean };

/** A deadline as the API returns it; `dueDate` is a calendar day, `YYYY-MM-DD`. */
export type DeadlineView = {
  id: string;
  title: string;
  dueDate: string;
  done: boolean;
  doneAt?: Date;
};

/** A deadline outside its case page (calendar), with the case it belongs to. */
export type CaseDeadlineItem = Omit<DeadlineView, 'doneAt'> & {
  case: { id: string; reference: string; title: string; status: CaseStatus };
};

/** Deadlines still to do (dashboard): `items` is cut to the first ones, the counts are not. */
export type PendingDeadlines = {
  /** Earliest first, so the overdue ones come first. */
  items: CaseDeadlineItem[];
  total: number;
  /** Not done and due before today. */
  overdueCount: number;
  /** In how many cases those overdue deadlines are. */
  overdueCaseCount: number;
};

/** What the dashboard counts on the user's cases. */
export type CaseFigures = {
  byStatus: Record<CaseStatus, number>;
  ongoingByType: Record<CaseType, number>;
  /** Cases opened per day (UTC), days without any left out. */
  openedByDay: { day: string; count: number }[];
};

/** What the dashboard counts on the deadlines of the user's ongoing cases. */
export type DeadlineFigures = {
  overdueBefore: number;
  todoByDay: { day: string; count: number }[];
  doneByDay: { day: string; count: number }[];
};

/** A lawyer's ongoing cases. A case with two lawyers counts for both. */
export type LawyerWorkload = AssigneeView & { count: number };

/** A case in a list. */
export type CaseListItem = {
  id: string;
  reference: string;
  title: string;
  type: CaseType;
  status: CaseStatus;
  court?: string;
  opposingParty?: string;
  client: { id: string; displayName: string; status: ClientStatus } | null;
  assignedLawyers: AssigneeView[];
  assignedAssistants: AssigneeView[];
  /** Deadlines not done whose day is before today (server's UTC day). */
  overdueCount: number;
  /** The earliest deadline not done yet, overdue or not. */
  nextDeadline: DeadlineView | null;
  createdAt: Date;
  updatedAt: Date;
};

/** What the signed-in user may do on this case: the UI shows buttons from it. */
export type CasePermissions = {
  edit: boolean;
  changeStatus: boolean;
  manageDeadlines: boolean;
  manageDocuments: boolean;
  /** Add, edit and delete hearings, meetings and reminders of the case. */
  manageEvents: boolean;
};

/** A case as `GET /cases/:id` returns it. */
export type CaseView = CaseListItem & {
  description?: string;
  createdBy: { id: string; name: string } | null;
  /** Every deadline, by due day (then by creation). */
  deadlines: DeadlineView[];
  permissions: CasePermissions;
};
