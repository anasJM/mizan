import { addDays, format, formatDistanceToNow, parseISO } from "date-fns";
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
