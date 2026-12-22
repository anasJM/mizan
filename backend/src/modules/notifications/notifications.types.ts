import type { EventType } from '../calendar/events.types.js';

export const NOTIFICATION_TYPES = [
  'EVENT_REMINDER',
  'DEADLINE_REMINDER',
  'DOCUMENT_READY',
  'DOCUMENT_FAILED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** How many notifications the bell shows. */
export const LATEST_LIMIT = 20;
/** MongoDB deletes them by itself after this. */
export const KEEP_DAYS = 60;

/** The facts, not a sentence: the frontend writes the French text ("Demain", "Dans 6 jours"…). */
export type NotificationDetails = {
  /** Title of the event, deadline or document. */
  title: string;
  /** EVENT_REMINDER only. */
  eventType?: EventType;
  /** EVENT_REMINDER only: when it starts. */
  start?: Date;
  /** DEADLINE_REMINDER only: "YYYY-MM-DD". */
  dueDate?: string;
};

export type NewNotification = {
  userId: string;
  type: NotificationType;
  /** What makes it unique for this user: the same key is never sent twice. */
  key: string;
  /** The event, deadline or document. */
  entityId: string;
  caseId?: string;
  details: NotificationDetails;
};

/** A notification as the API returns it. */
export type NotificationView = {
  id: string;
  type: NotificationType;
  entityId: string;
  case: { id: string; reference: string } | null;
  details: NotificationDetails;
  read: boolean;
  createdAt: Date;
};

/** `GET /notifications`: the latest ones, and how many are unread in all (not only among these). */
export type NotificationList = { items: NotificationView[]; unreadCount: number };
