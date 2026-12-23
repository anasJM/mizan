import { addDays, dateToDay, dayToDate } from '../cases/deadline-dates.js';

/**
 * The days behind the dashboard's figures. Everything is a calendar day (`YYYY-MM-DD`) in UTC,
 * which is Morocco's day too (see deadline-dates.ts). Weeks start on Monday.
 */

export const DASHBOARD_PERIODS = ['30d', '90d', '12m'] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

/** From `from` to `to`, both included. */
export type DayRange = { from: string; to: string };
export type DayCount = { day: string; count: number };

const PERIOD_DAYS = { '30d': 30, '90d': 90 } as const;
/** Whole weeks on the "new cases" chart: a week cut by the period would look like a quiet one. */
const CHART_WEEKS = { '30d': 5, '90d': 13 } as const;
const CHART_MONTHS = 12;

/** The Monday of the day's week. */
export function mondayOf(day: string): string {
  const weekday = dayToDate(day).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** The period ending today (included), and the one of the same length just before it. */
export function periodRanges(
  period: DashboardPeriod,
  today: string,
): { current: DayRange; previous: DayRange } {
  const from = period === '12m' ? yearsBefore(today, 1) : addDays(today, 1 - PERIOD_DAYS[period]);
  const previousFrom = period === '12m' ? yearsBefore(today, 2) : addDays(from, -PERIOD_DAYS[period]);
  return {
    current: { from, to: today },
    previous: { from: previousFrom, to: addDays(from, -1) },
  };
}

/** The bars of the "new cases" chart: whole weeks, or whole months over 12 months. */
export function newCaseBuckets(period: DashboardPeriod, today: string): DayRange[] {
  if (period !== '12m') {
    const count = CHART_WEEKS[period];
    return weeksFrom(addDays(mondayOf(today), -7 * (count - 1)), count);
  }
  const { year, month } = partsOf(today);
  return Array.from({ length: CHART_MONTHS }, (_, index) => {
    const first = month - (CHART_MONTHS - 1) + index;
    return { from: utcDay(year, first, 1), to: utcDay(year, first + 1, 0) };
  });
}

/** `count` weeks in a row, starting on this Monday. */
export function weeksFrom(monday: string, count: number): DayRange[] {
  return Array.from({ length: count }, (_, index) => {
    const from = addDays(monday, 7 * index);
    return { from, to: addDays(from, 6) };
  });
}

/** How many fall between two days, both included. */
export function sumBetween(counts: DayCount[], { from, to }: DayRange): number {
  return counts.reduce((sum, { day, count }) => (day >= from && day <= to ? sum + count : sum), 0);
}

/** The day after the same date `years` years ago, so that a year ending today isn't one day too long. */
function yearsBefore(day: string, years: number): string {
  const { year, month, date } = partsOf(day);
  return utcDay(year - years, month, date + 1);
}

function partsOf(day: string): { year: number; month: number; date: number } {
  const value = dayToDate(day);
  return { year: value.getUTCFullYear(), month: value.getUTCMonth(), date: value.getUTCDate() };
}

/** Months and dates out of range roll over, as in Date.UTC (month 12 = January of the next year). */
function utcDay(year: number, month: number, date: number): string {
  return dateToDay(new Date(Date.UTC(year, month, date, 12)));
}
