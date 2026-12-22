import { describe, expect, it } from 'vitest';
import type { Role } from '../users/users.types.js';
import { dueDeadlineReminder, dueEventReminder, eventKey, recipients } from './due-reminders.js';

const start = new Date('2027-01-21T09:30:00Z');
const at = (iso: string) => new Date(iso);
const hearing = { type: 'HEARING' as const, start };
const meeting = { type: 'MEETING' as const, start };

describe('dueEventReminder', () => {
  it.each([
    ['2027-01-14T09:29:59Z', null],
    ['2027-01-14T09:30:00Z', 10_080],
    ['2027-01-20T09:29:59Z', 10_080],
    ['2027-01-20T09:30:00Z', 1440],
    ['2027-01-21T09:29:59Z', 1440],
    ['2027-01-21T09:30:00Z', null], // begun
  ])('hearing without its own reminder, at %s: %s', (now, expected) => {
    expect(dueEventReminder(hearing, at(now))).toBe(expected);
  });

  it('adds the event’s own reminder to the automatic ones', () => {
    const event = { ...hearing, reminderMinutesBefore: 60 };
    expect(dueEventReminder(event, at('2027-01-21T08:29:00Z'))).toBe(1440);
    expect(dueEventReminder(event, at('2027-01-21T08:30:00Z'))).toBe(60);
    const early = { ...hearing, reminderMinutesBefore: 20_160 };
    expect(dueEventReminder(early, at('2027-01-08T09:30:00Z'))).toBe(20_160);
  });

  it('gives a single reminder when "1 jour avant" is also the automatic one', () => {
    const event = { ...hearing, reminderMinutesBefore: 1440 };
    expect(dueEventReminder(event, at('2027-01-20T12:00:00Z'))).toBe(1440);
  });

  it('only uses the chosen reminder of a meeting', () => {
    expect(dueEventReminder(meeting, at('2027-01-21T09:00:00Z'))).toBeNull();
    const event = { ...meeting, reminderMinutesBefore: 60 };
    expect(dueEventReminder(event, at('2027-01-21T08:00:00Z'))).toBeNull();
    expect(dueEventReminder(event, at('2027-01-21T09:00:00Z'))).toBe(60);
  });

  it('sends "at the time of the event" from the start, for an hour', () => {
    const event = { ...meeting, reminderMinutesBefore: 0 };
    expect(dueEventReminder(event, at('2027-01-21T09:29:59Z'))).toBeNull();
    expect(dueEventReminder(event, at('2027-01-21T09:30:00Z'))).toBe(0);
    expect(dueEventReminder(event, at('2027-01-21T10:29:00Z'))).toBe(0);
    expect(dueEventReminder(event, at('2027-01-21T10:30:00Z'))).toBeNull();
  });

  it('says nothing about an event added after it took place', () => {
    const event = { ...hearing, reminderMinutesBefore: 1440 };
    expect(dueEventReminder(event, at('2027-02-01T09:00:00Z'))).toBeNull();
  });
});

describe('dueDeadlineReminder', () => {
  const deadline = { dueDate: '2027-01-08', done: false };
  it.each([
    ['2026-12-31', null],
    ['2027-01-01', 7],
    ['2027-01-06', 7],
    ['2027-01-07', 1],
    ['2027-01-08', 1],
    ['2027-01-09', null], // overdue
  ])('on %s: %s', (today, expected) => {
    expect(dueDeadlineReminder(deadline, today)).toBe(expected);
  });

  it('ignores a deadline that is done', () => {
    expect(dueDeadlineReminder({ ...deadline, done: true }, '2027-01-07')).toBeNull();
  });
});

describe('eventKey', () => {
  it('changes when the event moves', () => {
    expect(eventKey('a', start, 1440)).not.toBe(eventKey('a', at('2027-01-22T09:30:00Z'), 1440));
  });
});

describe('recipients', () => {
  const user = (role: Role, isActive = true) => ({ role, isActive });
  const users = new Map([
    ['lawyer', user('LAWYER')],
    ['assistant', user('ASSISTANT')],
    ['left', user('LAWYER', false)],
    ['outsider', user('LAWYER')],
    ['admin', user('ADMIN')],
  ]);

  it('case: the active team, and an invited admin, each once', () => {
    expect(recipients(['lawyer', 'assistant', 'left'], ['admin', 'lawyer'], users)).toEqual([
      'lawyer',
      'assistant',
      'admin',
    ]);
  });

  it('case: never someone who is not on it (any more), even its creator', () => {
    expect(recipients(['lawyer'], ['outsider'], users)).toEqual(['lawyer']);
  });

  it('no case: the creator and the participants, if active and known', () => {
    expect(recipients(null, ['outsider', 'left', 'unknown', 'outsider'], users)).toEqual(['outsider']);
  });
});
