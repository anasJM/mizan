import { addDays, dateToDay } from '../modules/cases/deadline-dates.js';

/** A fixed day (written in a document), or a number of days from today, moved to a working day. */
export type DemoDay = string | number;

const DAY_MS = 86_400_000;
/** Morocco's public holidays with a fixed date, `MM-DD`. The religious ones move every year. */
const HOLIDAYS = [
  '01-01',
  '01-11',
  '01-14',
  '05-01',
  '07-30',
  '08-14',
  '08-20',
  '08-21',
  '11-06',
  '11-18',
];

/**
 * The `YYYY-MM-DD` of a demo day. A weekend or a holiday becomes the next working day, or the one
 * before for a day in the past: what is overdue or done must not land on today.
 */
export function toDay(day: DemoDay): string {
  if (typeof day === 'string') return day;
  let date = dateToDay(new Date(Date.now() + day * DAY_MS));
  while (!isWorkingDay(date)) date = addDays(date, day < 0 ? -1 : 1);
  return date;
}

function isWorkingDay(day: string): boolean {
  const weekday = new Date(day).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !HOLIDAYS.includes(day.slice(5));
}
