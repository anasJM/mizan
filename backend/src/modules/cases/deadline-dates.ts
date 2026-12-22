/**
 * Deadlines are calendar days ("2026-12-24"), not instants. The API takes and returns
 * `YYYY-MM-DD`; the database stores the day at 12:00 UTC, so converting it to any
 * time zone between UTC-12 and UTC+11 (Morocco included) still gives the same day.
 */

/** "2026-12-24" → 2026-12-24T12:00:00Z. The DTO has already checked the format. */
export function dayToDate(day: string): Date {
  return new Date(`${day}T12:00:00.000Z`);
}

/** 2026-12-24T12:00:00Z → "2026-12-24" */
export function dateToDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Today in UTC, which is Morocco's day too: the country went back to UTC+0 for good on
 * 20 September 2026 (before that it was on UTC+1, except during Ramadan).
 */
export function todayDay(): string {
  return dateToDay(new Date());
}
