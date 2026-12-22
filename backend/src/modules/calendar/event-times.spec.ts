import { describe, expect, it } from 'vitest';
import {
  DAY_MS,
  END_BEFORE_START,
  EVENT_TOO_LONG,
  eventTimesError,
  INSTANT_PATTERN,
} from './event-times.js';

describe('INSTANT_PATTERN', () => {
  it.each([
    '2027-01-21T09:30Z',
    '2027-01-21T09:30:00Z',
    '2027-01-21T09:30:00.000Z',
    '2027-01-21T09:30:00+01:00',
    '2027-01-21T09:30:00-05:00',
  ])('accepts %s', (text) => {
    expect(INSTANT_PATTERN.test(text)).toBe(true);
    expect(Number.isNaN(new Date(text).getTime())).toBe(false);
  });

  it.each([
    '2027-01-21', // no time
    '2027-01-21T09:30', // no offset: the server would guess the time zone
    '2027-01-21T09:30:00',
    '2027-01-21 09:30Z',
    '2027-01-21T24:00Z',
    '2027-01-21T09:60Z',
    '0227-01-21T09:30Z',
    '2027-01-21T09:30Z\n',
    '21/01/2027 09:30',
  ])('refuses %j', (text) => {
    expect(INSTANT_PATTERN.test(text)).toBe(false);
  });
});

describe('eventTimesError', () => {
  const start = new Date('2027-01-21T09:30:00Z');
  const after = (ms: number) => new Date(start.getTime() + ms);

  it('accepts no end, a later end and the longest event', () => {
    expect(eventTimesError(start, null)).toBeNull();
    expect(eventTimesError(start, after(60_000))).toBeNull();
    expect(eventTimesError(start, after(31 * DAY_MS))).toBeNull();
  });

  it('refuses an end at or before the start, and an event that is too long', () => {
    expect(eventTimesError(start, start)).toBe(END_BEFORE_START);
    expect(eventTimesError(start, after(-60_000))).toBe(END_BEFORE_START);
    expect(eventTimesError(start, after(31 * DAY_MS + 1))).toBe(EVENT_TOO_LONG);
  });
});
