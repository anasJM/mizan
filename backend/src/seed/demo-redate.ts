import type { INestApplicationContext } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { ActivityLog } from '../modules/activity/schemas/activity-log.schema.js';
import { CalendarEvent } from '../modules/calendar/schemas/calendar-event.schema.js';
import { dayToDate } from '../modules/cases/deadline-dates.js';
import { Case } from '../modules/cases/schemas/case.schema.js';
import { Client } from '../modules/clients/schemas/client.schema.js';
import { NotificationsService } from '../modules/notifications/notifications.service.js';
import type { DemoCase } from './demo-data.js';
import { toDay } from './demo-days.js';

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

/**
 * Gives a case of demo-caseload.ts the dates of its description, counted from today: opening,
 * history, deadlines (done or not) and events. This is what puts a year of work on the dashboard;
 * run again before a demo, it brings the hearings back to today and tomorrow.
 *
 * Written straight to the database, unlike the rest of the seed: no service can open a case in the
 * past, and none should. Deadlines and events that people added to the case aren't moved; the lines
 * of its history are all spread again.
 */
export async function redateCase(
  app: INestApplicationContext,
  caseId: string,
  clientId: string,
  demo: DemoCase,
  openedDaysAgo: number,
): Promise<void> {
  const cases = modelOf<Case>(app, Case.name);
  const _id = new Types.ObjectId(caseId);
  const opened = new Date(`${toDay(-openedDaysAgo)}T09:30:00Z`);

  await redateDeadlines(app, cases, _id, demo);
  await redateEvents(app, _id, demo);
  const lastChange = await redateHistory(app, _id, opened);
  await redateClient(app, new Types.ObjectId(clientId), opened);
  // `collection` = the driver itself: Mongoose never changes a `createdAt`.
  await cases.collection.updateOne(
    { _id },
    { $set: { createdAt: opened, updatedAt: lastChange } },
  );
}

async function redateDeadlines(
  app: INestApplicationContext,
  cases: Model<Case>,
  _id: Types.ObjectId,
  demo: DemoCase,
): Promise<void> {
  const kase = await cases.findById(_id).select('deadlines');
  for (const deadline of kase?.deadlines ?? []) {
    const wanted = demo.deadlines.find(({ title }) => title === deadline.title);
    if (!wanted) continue;
    const dueDate = dayToDate(toDay(wanted.day));
    const doneAt =
      wanted.doneDay === undefined
        ? undefined
        : notAfterNow(dayToDate(toDay(wanted.doneDay)));
    await cases.collection.updateOne(
      { _id },
      {
        $set: {
          'deadlines.$[item].dueDate': dueDate,
          'deadlines.$[item].done': doneAt !== undefined,
          ...(doneAt && { 'deadlines.$[item].doneAt': doneAt }),
        },
        ...(!doneAt && { $unset: { 'deadlines.$[item].doneAt': 1 } }),
      },
      { arrayFilters: [{ 'item._id': deadline._id }] },
    );
    // Same rule as in the app: done or moved, its reminders are out of date.
    if (doneAt || deadline.dueDate.getTime() !== dueDate.getTime()) {
      await app.get(NotificationsService).removeFor(deadline._id.toString());
    }
  }
}

async function redateEvents(
  app: INestApplicationContext,
  caseId: Types.ObjectId,
  demo: DemoCase,
): Promise<void> {
  const events = modelOf<CalendarEvent>(app, CalendarEvent.name);
  for (const event of await events.find({ case: caseId })) {
    const wanted = demo.events.find(({ title }) => title === event.title);
    if (!wanted) continue;
    const day = toDay(wanted.day);
    const start = new Date(`${day}T${wanted.start}:00Z`);
    if (event.start.getTime() === start.getTime()) continue;
    const end = wanted.end && new Date(`${day}T${wanted.end}:00Z`);
    await events.updateOne(
      { _id: event._id },
      { $set: { start, ...(end && { end }) } },
    );
    await app.get(NotificationsService).removeFor(event._id.toString());
  }
}

/** Spreads the case's history from its opening to today. Returns the date of the last line. */
async function redateHistory(
  app: INestApplicationContext,
  caseId: Types.ObjectId,
  opened: Date,
): Promise<Date> {
  const activity = modelOf<ActivityLog>(app, ActivityLog.name);
  // By _id, the order in which things were done: createdAt is what changes here.
  const entries = await activity.find({ case: caseId }).sort({ _id: 1 });
  const span = Date.now() - opened.getTime();
  let last = opened;
  for (const [index, entry] of entries.entries()) {
    let createdAt = opened;
    if (index > 0) {
      const share = 1 - index / entries.length;
      const day = toDay(-Math.round((span * share) / DAY_MS));
      const time = new Date(`${day}T${10 + ((index * 3) % 7)}:15:00Z`);
      // Never before the previous line, never in the future.
      const earliest = last.getTime() + MINUTE_MS;
      createdAt = notAfterNow(new Date(Math.max(time.getTime(), earliest)));
    }
    await activity.collection.updateOne(
      { _id: entry._id },
      { $set: { createdAt, updatedAt: createdAt } },
    );
    last = createdAt;
  }
  return last;
}

/** A client is registered before their first case; their later cases don't change that ($min). */
async function redateClient(
  app: INestApplicationContext,
  _id: Types.ObjectId,
  opened: Date,
): Promise<void> {
  const createdAt = new Date(opened.getTime() - 30 * MINUTE_MS);
  await modelOf<Client>(app, Client.name).collection.updateOne(
    { _id },
    { $min: { createdAt } },
  );
  await modelOf<ActivityLog>(app, ActivityLog.name).collection.updateOne(
    { entityType: 'CLIENT', entityId: _id, action: 'CREATED' },
    { $min: { createdAt, updatedAt: createdAt } },
  );
}

function modelOf<T>(app: INestApplicationContext, name: string): Model<T> {
  return app.get<Model<T>>(getModelToken(name), { strict: false });
}

function notAfterNow(date: Date): Date {
  return new Date(Math.min(date.getTime(), Date.now()));
}
