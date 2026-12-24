import type { ActivityEntry } from '../activity/activity.types.js';
import type { EventView } from '../calendar/events.types.js';
import type { DocumentListItem } from '../documents/documents.types.js';

/** How many of each the page shows; the counts cover all of them. */
export const OVERVIEW_EVENTS = 5;
export const OVERVIEW_DOCUMENTS = 5;
export const OVERVIEW_ACTIVITY = 6;

/** `GET /cases/:id/overview`: what the case page shows around the case itself. */
export type CaseOverview = {
  /** Today's hearing counts until the end of the day. */
  nextHearing: EventView | null;
  /** The next events of any type, earliest first. */
  upcomingEvents: EventView[];
  /** Newest first. */
  recentDocuments: DocumentListItem[];
  /** Newest first. */
  activity: ActivityEntry[];
  counts: { documents: number; upcomingEvents: number };
};
