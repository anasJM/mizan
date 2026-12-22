import type { EventType } from '../calendar/events.types.js';
import type { Role } from '../users/users.types.js';

/*
 * When a reminder is due, and for whom. Pure functions (unit-tested): a silent bug here is a
 * missed hearing.
 *
 * A reminder is due from its moment until the event itself, not only at that minute. So one missed
 * while the server slept (Render's free plan) is sent when it wakes up, and a hearing added 3 days
 * before its date is announced at once. Only the latest moment reached counts: a hearing added the
 * day before gives one reminder, not two.
 */

export const MINUTE_MS = 60_000;
const DAY_MINUTES = 1440;
/** Every hearing: 7 days and 1 day before, whatever its own reminder. */
const HEARING_MINUTES = [7 * DAY_MINUTES, DAY_MINUTES];
/** Deadlines: 7 days and 1 day before their day. */
const DEADLINE_DAYS = [7, 1];
/** "À l'heure de l'événement" is still sent this long after the start. */
export const START_GRACE_MS = 60 * MINUTE_MS;

type RemindedEvent = { type: EventType; start: Date; reminderMinutesBefore?: number | null };

/** The latest reminder reached, in minutes before the start; null when none is due. */
export function dueEventReminder(event: RemindedEvent, now: Date): number | null {
  const moments = event.type === 'HEARING' ? [...HEARING_MINUTES] : [];
  if (typeof event.reminderMinutesBefore === 'number') moments.push(event.reminderMinutesBefore);

  const untilStart = event.start.getTime() - now.getTime();
  // The event has begun: only "at the time of the event" can still be sent, for a while.
  if (untilStart <= 0) return moments.includes(0) && -untilStart < START_GRACE_MS ? 0 : null;

  const reached = moments.filter((minutes) => untilStart <= minutes * MINUTE_MS);
  return reached.length > 0 ? Math.min(...reached) : null;
}

/**
 * The latest reminder reached, in days before the deadline; null when none is due. Days are
 * "YYYY-MM-DD", so D-1 is due from midnight. The day itself still counts as D-1; an overdue
 * deadline gets no reminder (the dashboard shows it in red).
 */
export function dueDeadlineReminder(
  deadline: { dueDate: string; done: boolean },
  today: string,
): number | null {
  if (deadline.done) return null;
  const daysLeft = (Date.parse(deadline.dueDate) - Date.parse(today)) / (DAY_MINUTES * MINUTE_MS);
  if (daysLeft < 0) return null;
  const reached = DEADLINE_DAYS.filter((days) => daysLeft <= days);
  return reached.length > 0 ? Math.min(...reached) : null;
}

/** The start is part of the key: an event moved to another time is announced again. */
export function eventKey(eventId: string, start: Date, minutes: number): string {
  return `event:${eventId}:${start.toISOString()}:${minutes}`;
}

export function deadlineKey(deadlineId: string, dueDate: string, days: number): string {
  return `deadline:${deadlineId}:${dueDate}:${days}`;
}

/**
 * Who is told about an event or a deadline. With a case: its team, plus the invited people who can
 * see the case without being on it (admins). Without a case: the invited people. `users` holds the
 * accounts involved; deactivated ones are left out.
 */
export function recipients(
  team: string[] | null,
  invited: string[],
  users: Map<string, { role: Role; isActive: boolean }>,
): string[] {
  const ids = new Set([...(team ?? []), ...invited]);
  return [...ids].filter((id) => {
    const user = users.get(id);
    if (!user?.isActive) return false;
    return team === null || team.includes(id) || user.role === 'ADMIN';
  });
}
