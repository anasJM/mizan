import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";

/*
 * Event times are shown and typed in the FIRM's time, not the browser's: a 9:30 hearing in
 * Casablanca is at 9:30 even on a laptop abroad.
 *
 * Morocco has been on UTC+0 all year since 20 September 2026, so firm time = UTC. We don't ask the
 * browser for "Africa/Casablanca": a computer without that update still answers UTC+1, and would
 * show every hearing one hour late.
 */

/** "2027-01-21T09:30:00.000Z" → "2027-01-21" */
export function firmDay(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

/** "2027-01-21T09:30:00.000Z" → "09:30" */
export function firmTime(iso: string): string {
  return new Date(iso).toISOString().slice(11, 16);
}

/** A day and a time typed in a form → the instant the API expects. */
export function firmInstant(day: string, time: string): string {
  return `${day}T${time}:00Z`;
}

/**
 * The same clock reading as a local Date (9:30 in Casablanca → 9:30 here). Only for the calendar
 * grid and date-fns formatting, which read local hours; never send it to the API.
 */
export function toGridDate(iso: string): Date {
  return parseISO(new Date(iso).toISOString().slice(0, 19));
}

/** Now on the firm's clock, for the calendar's "today" and current-time line. */
export function gridNow(): Date {
  return toGridDate(new Date().toISOString());
}

/** "jeudi 21 janvier 2027" */
export function formatLongDay(day: string): string {
  return format(parseISO(day), "EEEE d MMMM yyyy", { locale: fr });
}
