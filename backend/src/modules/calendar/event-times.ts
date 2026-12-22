import { MAX_EVENT_DAYS } from './events.types.js';

/**
 * Event times are instants. The API only accepts a date and time WITH its offset ("Z" or
 * "+01:00"): without one, the server would guess the time zone (Render runs in UTC, a laptop
 * may not) and a 9:30 hearing could silently move. Years 2000-2099 catch typos such as 0226.
 */
export const INSTANT_PATTERN =
  /^20\d{2}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
export const INSTANT_MESSAGE =
  'La date doit contenir le jour, l’heure et le fuseau horaire (ex. 2027-01-21T09:30:00Z)';

export const DAY_MS = 86_400_000;

export const END_BEFORE_START = 'La fin doit être après le début';
export const EVENT_TOO_LONG = `Un événement ne peut pas durer plus de ${MAX_EVENT_DAYS} jours`;

/** What's wrong with these times, in French, or null when they are fine. */
export function eventTimesError(start: Date, end: Date | null): string | null {
  if (!end) return null;
  if (end.getTime() <= start.getTime()) return END_BEFORE_START;
  if (end.getTime() - start.getTime() > MAX_EVENT_DAYS * DAY_MS) return EVENT_TOO_LONG;
  return null;
}
