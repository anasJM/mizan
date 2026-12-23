import { describe, expect, it } from 'vitest';
import { addDays } from '../cases/deadline-dates.js';
import {
  mondayOf,
  newCaseBuckets,
  periodRanges,
  sumBetween,
  weeksFrom,
  type DayRange,
} from './dashboard-periods.js';

const lengthOf = ({ from, to }: DayRange) =>
  (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000 + 1;

describe('mondayOf', () => {
  it.each([
    ['2026-12-21', '2026-12-21'], // Monday
    ['2026-12-23', '2026-12-21'],
    ['2026-12-27', '2026-12-21'], // Sunday ends the week, it doesn't start one
    ['2027-01-01', '2026-12-28'], // across the year
  ])('%s → %s', (day, monday) => {
    expect(mondayOf(day)).toBe(monday);
  });
});

describe('periodRanges', () => {
  it('counts today in the 30 days, and puts the previous 30 just before', () => {
    expect(periodRanges('30d', '2026-12-23')).toEqual({
      current: { from: '2026-11-24', to: '2026-12-23' },
      previous: { from: '2026-10-25', to: '2026-11-23' },
    });
  });

  it.each(['30d', '90d'] as const)('%s: both ranges have the same length, with no gap', (period) => {
    const { current, previous } = periodRanges(period, '2026-12-23');
    expect(lengthOf(current)).toBe(Number.parseInt(period, 10));
    expect(lengthOf(previous)).toBe(lengthOf(current));
    expect(addDays(previous.to, 1)).toBe(current.from);
  });

  it('12 months: from the day after the same date last year', () => {
    expect(periodRanges('12m', '2026-12-23')).toEqual({
      current: { from: '2025-12-24', to: '2026-12-23' },
      previous: { from: '2024-12-24', to: '2025-12-23' },
    });
  });

  it('12 months: ends of month and leap years roll over', () => {
    expect(periodRanges('12m', '2026-12-31').current.from).toBe('2026-01-01');
    expect(periodRanges('12m', '2028-02-29').current.from).toBe('2027-03-02');
  });
});

describe('newCaseBuckets', () => {
  it.each([
    ['30d', 5, '2026-11-23'],
    ['90d', 13, '2026-09-28'],
  ] as const)('%s: %i whole weeks, the last one is the current week', (period, count, first) => {
    const buckets = newCaseBuckets(period, '2026-12-23');
    expect(buckets).toHaveLength(count);
    expect(buckets[0]?.from).toBe(first);
    expect(buckets.at(-1)).toEqual({ from: '2026-12-21', to: '2026-12-27' });
  });

  it('12m: 12 whole months, across the year', () => {
    const buckets = newCaseBuckets('12m', '2027-02-10');
    expect(buckets).toHaveLength(12);
    expect(buckets[0]).toEqual({ from: '2026-03-01', to: '2026-03-31' });
    expect(buckets[9]).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(buckets.at(-1)).toEqual({ from: '2027-02-01', to: '2027-02-28' });
  });

  it.each(['30d', '90d', '12m'] as const)('%s: no day is missing or counted twice', (period) => {
    const buckets = newCaseBuckets(period, '2026-12-31');
    for (const [index, bucket] of buckets.slice(1).entries()) {
      expect(bucket.from).toBe(addDays(buckets[index]!.to, 1));
    }
  });
});

describe('weeksFrom and sumBetween', () => {
  it('puts each day in its own week, Monday and Sunday included', () => {
    const counts = [
      { day: '2026-12-20', count: 5 },
      { day: '2026-12-21', count: 1 },
      { day: '2026-12-27', count: 2 },
      { day: '2026-12-28', count: 4 },
      { day: '2027-01-04', count: 8 },
    ];
    expect(weeksFrom('2026-12-21', 2).map((week) => sumBetween(counts, week))).toEqual([3, 4]);
  });
});
