import type { CaseDeadlineItem, CaseStatus } from '../cases/cases.types.js';

/** No DEADLINE: deadlines live in their case and are only shown in the calendar. */
export const EVENT_TYPES = ['HEARING', 'MEETING', 'REMINDER'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const TITLE_MIN = 2;
export const TITLE_MAX = 200;
export const LOCATION_MAX = 200;
export const MAX_PARTICIPANTS = 20;
/** 30 days. */
export const MAX_REMINDER_MINUTES = 43_200;
/** The longest event. It also bounds how far back the calendar looks for events still going on. */
export const MAX_EVENT_DAYS = 31;
/** The widest `?from=&to=`: enough for a month view (6 weeks) and a dashboard. */
export const MAX_RANGE_DAYS = 100;

/** An event as the API returns it. `start` and `end` are instants (ISO, UTC). */
export type EventView = {
  id: string;
  title: string;
  type: EventType;
  start: Date;
  end?: Date;
  location?: string;
  case: { id: string; reference: string; title: string; status: CaseStatus } | null;
  participants: { id: string; name: string; isActive: boolean }[];
  reminderMinutesBefore?: number;
  createdBy: { id: string; name: string } | null;
  /** `manage`: edit and delete. False when the case is archived. */
  permissions: { manage: boolean };
};

/** `GET /events`: everything the calendar shows between two instants. Deadlines are read-only here. */
export type CalendarView = { events: EventView[]; deadlines: CaseDeadlineItem[] };
