import { addDays, differenceInCalendarDays, format, formatDistanceToNow, parseISO } from "date-fns";
import { fr } from "date-fns/locale";

/** "18 déc. 2026" */
export function formatDate(value: string | Date): string {
  return format(new Date(value), "d MMM yyyy", { locale: fr });
}

/** "18 déc. 2026 à 14:05" (24 h) */
export function formatDateTime(value: string | Date): string {
  return format(new Date(value), "d MMM yyyy 'à' HH:mm", { locale: fr });
}

/** "il y a 2 heures" */
export function formatRelative(value: string | Date): string {
  return formatDistanceToNow(new Date(value), { addSuffix: true, locale: fr });
}

/** Today as a calendar day in the browser's time zone: "2026-12-18". */
export function todayDay(): string {
  return format(new Date(), "yyyy-MM-dd");
}

/** "2026-12-24" → "24 déc. 2026", the same day wherever the browser is. */
export function formatDay(day: string): string {
  // parseISO reads a date-only string as local midnight (new Date() would read it as UTC).
  return format(parseISO(day), "d MMM yyyy", { locale: fr });
}

/** 2_048 → "2 Ko", 1_572_864 → "1,5 Mo" (French units and decimal comma). */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} Ko`;
  return `${(kb / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;
}

/** Deadlines due within this many days are "soon" (amber). */
export const SOON_DAYS = 7;

export type DeadlineState = "done" | "overdue" | "soon" | "later";

/**
 * Overdue: not done and its day is before today (a deadline due today isn't overdue yet).
 * Soon: due today or within the next 7 days. Days are compared as "YYYY-MM-DD" strings.
 */
export function deadlineState(deadline: { dueDate: string; done: boolean }): DeadlineState {
  if (deadline.done) return "done";
  const today = todayDay();
  if (deadline.dueDate < today) return "overdue";
  const soonLimit = format(addDays(parseISO(today), SOON_DAYS), "yyyy-MM-dd");
  return deadline.dueDate <= soonLimit ? "soon" : "later";
}

/** Text color of a deadline: red when overdue, amber within 7 days. */
export const DEADLINE_STATE_STYLES: Record<DeadlineState, string> = {
  overdue: "text-destructive",
  soon: "text-warning",
  later: "text-muted-foreground",
  done: "text-muted-foreground",
};

/** Two calendar days → "En retard de 3 jours", "Aujourd'hui", "Demain", "Dans 5 jours". */
export function relativeDay(day: string, today: string): string {
  const days = differenceInCalendarDays(parseISO(day), parseISO(today));
  if (days < 0) return `En retard de ${-days} jour${days < -1 ? "s" : ""}`;
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  return `Dans ${days} jours`;
}

/** How late or how close a deadline is; nothing when it's done or further than a week away. */
export function dueLabel(deadline: { dueDate: string }, state: DeadlineState): string | null {
  return state === "done" || state === "later" ? null : relativeDay(deadline.dueDate, todayDay());
}
