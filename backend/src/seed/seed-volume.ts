import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Logger, type INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { Types, type Connection, type Model } from 'mongoose';
import { AppModule } from '../app.module.js';
import { ActivityLog } from '../modules/activity/schemas/activity-log.schema.js';
import { AiService } from '../modules/ai/ai.service.js';
import { DocumentChunk } from '../modules/ai/schemas/document-chunk.schema.js';
import { CalendarEvent } from '../modules/calendar/schemas/calendar-event.schema.js';
import {
  addDays,
  dayToDate,
  todayDay,
} from '../modules/cases/deadline-dates.js';
import { Case } from '../modules/cases/schemas/case.schema.js';
import { Counter } from '../modules/cases/schemas/counter.schema.js';
import { Client } from '../modules/clients/schemas/client.schema.js';
import { LegalDocument } from '../modules/documents/schemas/legal-document.schema.js';
import { extractText } from '../modules/documents/text-extraction.js';
import { Notification } from '../modules/notifications/schemas/notification.schema.js';
import { StorageService } from '../modules/storage/storage.service.js';
import { UsersService } from '../modules/users/users.service.js';
import {
  CASE_COUNT,
  CLIENT_COUNT,
  SOURCE_FILES,
  VOLUME_USERS,
  volumeCase,
  volumeClient,
  volumeDocument,
  type SourceFileKey,
  type VolumeUserKey,
} from './volume-data.js';

const PASSWORD_MIN = 12;
const UPLOADS_AT_ONCE = 6;
const FILES_DIR = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'docs',
  'demo-documents',
);

const logger = new Logger('SeedVolume');

type Team = Record<VolumeUserKey, Types.ObjectId>;
type SourceFile = { buffer: Buffer; text: string };

/**
 * `npm run seed:volume`: 50 clients, 200 cases and their documents (volume-data.ts), plus the four
 * accounts of the Playwright tests. `npm run seed:volume -- --remove` takes the data away again.
 *
 * - LOCAL ONLY: it stops unless the database name ends in `-dev`.
 * - Written straight to the database: 200 cases opened over 18 months can't go through services
 *   that always open a case today.
 * - Every id is computed from the item's number. A new run replaces the same items, with dates that
 *   follow today and the same links and references; what people changed on them is lost.
 * - No AI call: the analyses are written in volume-data.ts, and the documents are marked as indexed
 *   without passages, so they never show in the semantic search or the assistant.
 */
async function seedVolume(): Promise<void> {
  try {
    process.loadEnvFile(); // variables already set in the shell win
  } catch {
    // No .env file: fine.
  }
  const password = process.env.E2E_PASSWORD ?? '';
  if (password.length < PASSWORD_MIN) {
    throw new Error(
      `Set E2E_PASSWORD (${PASSWORD_MIN}+ characters) in backend/.env`,
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    checkTarget(app);
    if (process.argv.includes('--remove')) {
      await removeVolume(app, { files: 'all' });
      await modelOf<Client>(app, Client.name).deleteMany({
        _id: { $in: clientIds() },
      });
      logger.log('Volume data removed (the e2e accounts stay)');
      return;
    }
    const team = await seedAccounts(app, password);
    await insertVolume(app, team);
  } finally {
    await app.close();
  }
}

function checkTarget(app: INestApplicationContext): void {
  const database = app.get<Connection>(getConnectionToken()).db?.databaseName;
  const { folder } = app.get(StorageService);
  logger.log(`Database: ${database} · Cloudinary folder: ${folder}`);
  if (!database?.endsWith('-dev') || database !== folder) {
    throw new Error(
      'Local data only: the database and CLOUDINARY_FOLDER must have the same name, ending in "-dev". Nothing was written',
    );
  }
}

async function seedAccounts(
  app: INestApplicationContext,
  password: string,
): Promise<Team> {
  const users = app.get(UsersService);
  const ids = {} as Team;
  for (const [key, values] of Object.entries(VOLUME_USERS)) {
    const existing = await users.findByEmail(values.email);
    if (existing && (existing.role !== values.role || !existing.isActive)) {
      throw new Error(
        `${values.email} must be an active ${values.role} account`,
      );
    }
    // The tests need E2E_PASSWORD to work, so an old password is replaced.
    if (existing) await users.updatePasswordHash(existing.id, password);
    const { id } = existing ?? (await users.create({ ...values, password }));
    ids[key as VolumeUserKey] = new Types.ObjectId(id);
  }
  logger.log(`${Object.keys(ids).length} e2e accounts ready`);
  return ids;
}

async function insertVolume(
  app: INestApplicationContext,
  team: Team,
): Promise<void> {
  const cases = modelOf<Case>(app, Case.name);
  const previous = await cases
    .find({ _id: { $in: caseIds() } })
    .select('reference');
  const references = new Map(
    previous.map(({ _id, reference }) => [_id.toString(), reference]),
  );
  // Their files are kept on Cloudinary: only the missing ones are sent.
  const stored = new Set(
    (
      await modelOf<LegalDocument>(app, LegalDocument.name)
        .find({ _id: { $in: documentIds() } })
        .select('storageId')
    ).map(({ storageId }) => storageId),
  );
  await removeVolume(app, { files: 'others' });
  await modelOf<Client>(app, Client.name).deleteMany({
    _id: { $in: clientIds() },
  });

  const rows = {
    clients: [] as object[],
    cases: [] as object[],
    documents: [] as object[],
    events: [] as object[],
    activity: [] as object[],
  };
  const sources = await readSources();
  const uploads: { id: string; source: SourceFileKey; storageId: string }[] =
    [];
  const { embeddingId } = app.get(AiService);
  const { folder } = app.get(StorageService);
  const today = todayDay();
  await assignReferences(app, references, today);

  for (let index = 0; index < CLIENT_COUNT; index += 1) {
    const _id = idOf('client', index);
    // Before every case (the oldest is 541 days old).
    const createdAt = at(addDays(today, -560 + (index % 15)), '09:00');
    rows.clients.push({
      _id,
      ...volumeClient(index),
      status: 'ACTIVE',
      createdBy: team.admin,
      createdAt,
      updatedAt: createdAt,
    });
    rows.activity.push(
      entry('CLIENT', _id, 'CREATED', team.admin, createdAt, { client: _id }),
    );
  }

  for (let index = 0; index < CASE_COUNT; index += 1) {
    const values = volumeCase(index);
    const _id = idOf('case', index);
    const client = idOf('client', values.clientIndex);
    const createdAt = at(addDays(today, -values.openedDaysAgo), '09:30');
    // Spread over the last weeks, never before the opening.
    const updatedAt = new Date(
      Math.max(
        createdAt.getTime() + 3_600_000,
        at(addDays(today, -1 - ((index * 13) % 60)), '16:00').getTime(),
      ),
    );
    const reference = references.get(_id.toString());
    const lawyer = team[values.lawyers[0]];
    const links = { client, case: _id };
    rows.cases.push({
      _id,
      reference,
      title: values.title,
      client,
      type: values.type,
      status: values.status,
      ...(values.status === 'ARCHIVED' && { previousStatus: 'CLOSED' }),
      court: values.court,
      opposingParty: values.opposingParty,
      assignedLawyers: values.lawyers.map((key) => team[key]),
      assignedAssistants: values.assistants.map((key) => team[key]),
      deadlines: values.deadlines.map(({ title, day, done }, position) => ({
        _id: idOf('deadline', index, position),
        title,
        dueDate: dayToDate(addDays(today, day)),
        done,
        ...(done && { doneAt: dayToDate(addDays(today, day - 1)) }),
      })),
      createdBy: lawyer,
      createdAt,
      updatedAt,
    });
    rows.activity.push(
      entry('CASE', _id, 'CASE_OPENED', lawyer, createdAt, {
        ...links,
        details: { label: reference },
      }),
    );
    if (values.status !== 'OPEN') {
      rows.activity.push(
        entry('CASE', _id, 'STATUS_CHANGED', lawyer, updatedAt, {
          ...links,
          details: { from: 'OPEN', to: values.status, label: reference },
        }),
      );
    }

    for (const [position, event] of values.events.entries()) {
      rows.events.push({
        _id: idOf('event', index, position),
        title: event.title,
        type: event.type,
        start: at(addDays(today, event.day), event.time),
        location: event.location,
        case: _id,
        participants: [lawyer],
        createdBy: lawyer,
        createdAt,
        updatedAt: createdAt,
      });
    }

    for (let position = 0; position < values.documentCount; position += 1) {
      const document = volumeDocument(index, position);
      const documentId = idOf('document', index, position);
      const { buffer, text } = sources[document.source];
      const isPdf = document.source === 'frenchPdf';
      const extension = isPdf ? 'pdf' : 'docx';
      const storageId = `${folder}/documents/${documentId.toString()}.${extension}`;
      const addedAt = new Date(createdAt.getTime() + (position + 1) * 60_000);
      uploads.push({
        id: documentId.toString(),
        source: document.source,
        storageId,
      });
      rows.documents.push({
        _id: documentId,
        title: document.title,
        originalName: document.originalName,
        fileType: isPdf ? 'PDF' : 'DOCX',
        mimeType: isPdf
          ? 'application/pdf'
          : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: buffer.length,
        storageId,
        case: _id,
        client,
        uploadedBy: lawyer,
        tags: position === 0 ? ['volume'] : ['volume', 'pièce jointe'],
        category: document.failed ? undefined : document.category,
        extractedText: text,
        textLength: text.length,
        ...(document.failed
          ? {
              processingStatus: 'FAILED',
              processingError:
                "L'analyse IA a échoué. Relancez-la dans un instant.",
            }
          : {
              processingStatus: 'READY',
              language: document.source === 'arabicDocx' ? 'ar' : 'fr',
              aiCategory: document.category,
              categoryConfidence: 0.94,
              summary: document.summary,
              keyPoints: document.keyPoints,
              extractedDates: [],
              analysisTruncated: false,
              analyzedAt: new Date(addedAt.getTime() + 20_000),
            }),
        // "Indexed", with no passage: the worker leaves it alone and the search never shows it.
        indexedAt: addedAt,
        indexModel: embeddingId,
        chunkCount: 0,
        createdAt: addedAt,
        updatedAt: addedAt,
      });
      rows.activity.push(
        entry('DOCUMENT', documentId, 'DOCUMENT_ADDED', lawyer, addedAt, {
          ...links,
          details: { label: document.title },
        }),
      );
    }
  }

  await insert(app, Client.name, rows.clients);
  await insert(app, Case.name, rows.cases);
  await insert(app, CalendarEvent.name, rows.events);
  await insert(app, ActivityLog.name, rows.activity);
  await uploadFiles(
    app,
    uploads.filter(({ storageId }) => !stored.has(storageId)),
    sources,
  );
  await insert(app, LegalDocument.name, rows.documents);
}

/**
 * Everything that hangs on the volume cases, added by the seed or by people since, but the clients.
 * `files: 'others'` keeps the seed's own files on Cloudinary: a new run uses them again.
 */
async function removeVolume(
  app: INestApplicationContext,
  { files }: { files: 'all' | 'others' },
): Promise<void> {
  const inCases = { case: { $in: caseIds() } };
  const outside = await modelOf<Case>(app, Case.name).countDocuments({
    client: { $in: clientIds() },
    _id: { $nin: caseIds() },
  });
  if (files === 'all' && outside > 0) {
    throw new Error(
      `${outside} case(s) were added to volume clients by hand: they would lose their client. Nothing was removed`,
    );
  }

  const documents = modelOf<LegalDocument>(app, LegalDocument.name);
  const own = new Set(documentIds().map(String));
  for (const { _id, storageId } of await documents
    .find(inCases)
    .select('storageId')) {
    if (files === 'all' || !own.has(_id.toString())) {
      await app.get(StorageService).remove(storageId);
    }
  }
  await modelOf<DocumentChunk>(app, DocumentChunk.name).deleteMany(inCases);
  await documents.deleteMany(inCases);
  await modelOf<CalendarEvent>(app, CalendarEvent.name).deleteMany(inCases);
  await modelOf<Notification>(app, Notification.name).deleteMany(inCases);
  await modelOf<ActivityLog>(app, ActivityLog.name).deleteMany({
    $or: [inCases, { entityType: 'CLIENT', entityId: { $in: clientIds() } }],
  });
  await modelOf<Case>(app, Case.name).deleteMany({ _id: { $in: caseIds() } });
}

/** Checked against the schema, then written as they are: Mongoose would change `updatedAt`. */
async function insert(
  app: INestApplicationContext,
  name: string,
  rows: object[],
): Promise<void> {
  const model = modelOf<{ _id: Types.ObjectId }>(app, name);
  const documents = [];
  for (const row of rows) {
    const document = new model(row);
    await document.validate();
    documents.push(document.toObject());
  }
  await model.collection.insertMany(documents);
  logger.log(`+ ${documents.length} ${model.collection.name}`);
}

/** Each document gets its own file, so deleting one in the app doesn't break the others. */
async function uploadFiles(
  app: INestApplicationContext,
  uploads: { source: SourceFileKey; storageId: string }[],
  sources: Record<SourceFileKey, SourceFile>,
): Promise<void> {
  const storage = app.get(StorageService);
  for (let start = 0; start < uploads.length; start += UPLOADS_AT_ONCE) {
    // `overwrite: false` in StorageService: a file already there is kept.
    await Promise.all(
      uploads
        .slice(start, start + UPLOADS_AT_ONCE)
        .map(({ source, storageId }) =>
          storage.upload(sources[source].buffer, storageId),
        ),
    );
  }
  logger.log(`${uploads.length} files on Cloudinary`);
}

async function readSources(): Promise<Record<SourceFileKey, SourceFile>> {
  const read = async (key: SourceFileKey): Promise<SourceFile> => {
    const buffer = await readFile(join(FILES_DIR, SOURCE_FILES[key]));
    return {
      buffer,
      text: await extractText(buffer, key === 'frenchPdf' ? 'PDF' : 'DOCX'),
    };
  };
  return {
    frenchPdf: await read('frenchPdf'),
    frenchDocx: await read('frenchDocx'),
    arabicDocx: await read('arabicDocx'),
  };
}

/**
 * Same counters as CasesService, but in the year the case was opened. Cases that already had a
 * reference keep it; the others get the next numbers, reserved in one write per year.
 */
async function assignReferences(
  app: INestApplicationContext,
  references: Map<string, string>,
  today: string,
): Promise<void> {
  const idsByYear = new Map<string, string[]>();
  for (const [index, id] of caseIds().entries()) {
    if (references.has(id.toString())) continue;
    const year = addDays(today, -volumeCase(index).openedDaysAgo).slice(0, 4);
    idsByYear.set(year, [...(idsByYear.get(year) ?? []), id.toString()]);
  }
  for (const [year, ids] of idsByYear) {
    const counter = await modelOf<Counter>(app, Counter.name).findOneAndUpdate(
      { _id: `case-${year}` },
      { $inc: { seq: ids.length } },
      { upsert: true, returnDocument: 'after' },
    );
    if (!counter) throw new Error('Case counter upsert returned nothing');
    const first = counter.seq - ids.length + 1;
    for (const [position, id] of ids.entries()) {
      references.set(
        id,
        `DOS-${year}-${String(first + position).padStart(4, '0')}`,
      );
    }
  }
}

function entry(
  entityType: string,
  entityId: Types.ObjectId,
  action: string,
  user: Types.ObjectId,
  createdAt: Date,
  links: { client: Types.ObjectId; case?: Types.ObjectId; details?: object },
): object {
  return {
    entityType,
    entityId,
    action,
    user,
    ...links,
    createdAt,
    updatedAt: createdAt,
  };
}

/** The same 24 hex characters for the same item, at every run. */
function idOf(kind: string, ...numbers: number[]): Types.ObjectId {
  const hash = createHash('sha1')
    .update(['mizan-volume', kind, ...numbers].join(':'))
    .digest('hex');
  return new Types.ObjectId(hash.slice(0, 24));
}
function clientIds(): Types.ObjectId[] {
  return Array.from({ length: CLIENT_COUNT }, (_, index) =>
    idOf('client', index),
  );
}
function caseIds(): Types.ObjectId[] {
  return Array.from({ length: CASE_COUNT }, (_, index) => idOf('case', index));
}
function documentIds(): Types.ObjectId[] {
  return Array.from({ length: CASE_COUNT }, (_, index) =>
    Array.from({ length: volumeCase(index).documentCount }, (_, position) =>
      idOf('document', index, position),
    ),
  ).flat();
}

/** Morocco's clock is UTC. */
function at(day: string, time: string): Date {
  return new Date(`${day}T${time}:00Z`);
}

function modelOf<T>(app: INestApplicationContext, name: string): Model<T> {
  return app.get<Model<T>>(getModelToken(name), { strict: false });
}

try {
  await seedVolume();
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
