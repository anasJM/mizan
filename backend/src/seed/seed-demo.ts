import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  HttpException,
  Logger,
  ValidationPipe,
  type INestApplicationContext,
  type Type,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AppModule } from '../app.module.js';
import { CreateEventDto } from '../modules/calendar/dto/create-event.dto.js';
import { EventsService } from '../modules/calendar/events.service.js';
import { CaseDeadlinesService } from '../modules/cases/case-deadlines.service.js';
import { CasesService } from '../modules/cases/cases.service.js';
import type { CaseView } from '../modules/cases/cases.types.js';
import { dateToDay } from '../modules/cases/deadline-dates.js';
import { CreateCaseDto } from '../modules/cases/dto/create-case.dto.js';
import { CreateDeadlineDto } from '../modules/cases/dto/create-deadline.dto.js';
import { ListCasesQueryDto } from '../modules/cases/dto/list-cases-query.dto.js';
import { ClientsService } from '../modules/clients/clients.service.js';
import type {
  ClientValues,
  ClientView,
} from '../modules/clients/clients.types.js';
import { CreateClientDto } from '../modules/clients/dto/create-client.dto.js';
import { ListClientsQueryDto } from '../modules/clients/dto/list-clients-query.dto.js';
import { DocumentsService } from '../modules/documents/documents.service.js';
import { ListDocumentsQueryDto } from '../modules/documents/dto/list-documents-query.dto.js';
import { UploadDocumentDto } from '../modules/documents/dto/upload-document.dto.js';
import { StorageService } from '../modules/storage/storage.service.js';
import { CreateUserDto } from '../modules/users/dto/create-user.dto.js';
import { UsersService } from '../modules/users/users.service.js';
import type { AuthUser } from '../modules/users/users.types.js';
import { DEMO_CASES, DEMO_USERS, type DemoCase } from './demo-data.js';
import { toDay } from './demo-days.js';
import { redateCase } from './demo-redate.js';

/** These accounts may be reachable from the internet: longer than the app's own minimum (8). */
const PASSWORD_MIN = 12;
const FILES_DIR = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  'docs',
  'demo-documents',
);

const logger = new Logger('SeedDemo');

type Team = Record<keyof typeof DEMO_USERS, AuthUser>;

/**
 * `npm run seed:demo`: the demo accounts, clients, cases and documents (demo-data.ts).
 *
 * - Goes through the app's own services, each acting as the right person, so the access rules,
 *   the client history and the case references are real.
 * - Safe to run again: whatever exists is left untouched, only what is missing is added. Except
 *   the dates of the cases of demo-caseload.ts, which follow today (demo-redate.ts).
 * - Never calls the AI: the documents wait as UPLOADED for the running backend.
 */
async function seedDemo(): Promise<void> {
  try {
    process.loadEnvFile(); // variables already set in the shell win
  } catch {
    // No .env file (e.g. vars set in the shell): fine.
  }
  const password = process.env.SEED_DEMO_PASSWORD ?? '';
  if (password.length < PASSWORD_MIN) {
    throw new Error(
      `Set SEED_DEMO_PASSWORD (${PASSWORD_MIN}+ characters) in backend/.env or in the shell`,
    );
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    checkTarget(app);
    const team = await seedTeam(app, password);
    for (const demoCase of DEMO_CASES) await seedCase(app, team, demoCase);
    logger.log(
      'Done. The running backend analyses the new documents within a few minutes',
    );
  } finally {
    await app.close();
  }
}

/**
 * The database and the Cloudinary folder have the same name in each environment (`mizan`,
 * `mizan-dev`). Different names = one of them was forgotten in the shell: stop before writing.
 */
function checkTarget(app: INestApplicationContext): void {
  const database = app.get<Connection>(getConnectionToken()).db?.databaseName;
  const { folder } = app.get(StorageService);
  logger.log(`Database: ${database} · Cloudinary folder: ${folder}`);
  if (database !== folder) {
    throw new Error(
      'The database and CLOUDINARY_FOLDER must have the same name. Nothing was written',
    );
  }
}

async function seedTeam(
  app: INestApplicationContext,
  password: string,
): Promise<Team> {
  const users = app.get(UsersService);
  const account = async (
    values: (typeof DEMO_USERS)[keyof typeof DEMO_USERS],
  ): Promise<AuthUser> => {
    const existing = await users.findByEmail(values.email);
    if (!existing) {
      logger.log(`+ account ${values.email} (${values.role})`);
      return users.create(await toDto(CreateUserDto, { ...values, password }));
    }
    if (existing.role !== values.role || !existing.isActive) {
      throw new Error(
        `${values.email} must be an active ${values.role} account: fix it in /utilisateurs, then run again`,
      );
    }
    logger.log(`= account ${values.email} (password unchanged)`);
    return existing;
  };
  return {
    lawyer: await account(DEMO_USERS.lawyer),
    secondLawyer: await account(DEMO_USERS.secondLawyer),
    thirdLawyer: await account(DEMO_USERS.thirdLawyer),
    assistant: await account(DEMO_USERS.assistant),
  };
}

async function seedCase(
  app: INestApplicationContext,
  team: Team,
  demo: DemoCase,
): Promise<void> {
  const client = await seedClient(app, team.assistant, demo.client);
  const kase = await findOrCreateCase(app, team, demo, client);
  if (kase.status === 'ARCHIVED') {
    logger.log(`  ${kase.reference} is archived (read-only): nothing added`);
  } else {
    // The assistant does the intake, on the cases they are assigned to.
    const opener = team[demo.lawyers[0]];
    const clerk = demo.assistant ? team.assistant : opener;
    const documentIds = await seedDocuments(app, clerk, kase, demo);
    await seedDeadlines(app, clerk, kase, demo);
    await seedEvents(app, team, kase, demo, documentIds);
    // Last: an archived case is read-only.
    if (demo.status === 'ARCHIVED') {
      await app.get(CasesService).archive(opener, kase.id);
    }
  }
  if (demo.openedDaysAgo !== undefined) {
    await redateCase(app, kase.id, client.id, demo, demo.openedDaysAgo);
  }
}

/** Found by CIN or ICE, which are unique. One that belongs to somebody else stops the seed. */
async function seedClient(
  app: INestApplicationContext,
  actor: AuthUser,
  values: ClientValues,
): Promise<ClientView> {
  const clients = app.get(ClientsService);
  const key = values.type === 'COMPANY' ? 'ice' : 'cin';
  const query = await toDto(ListClientsQueryDto, {
    q: values[key],
    status: 'ALL',
    limit: 100,
  });
  const existing = (await clients.list(query)).data.find(
    (client) => client[key] === values[key],
  );
  if (!existing) {
    const created = await clients.create(
      actor,
      await toDto(CreateClientDto, values),
    );
    logger.log(`+ client ${created.displayName}`);
    return created;
  }

  const nameFields =
    values.type === 'COMPANY'
      ? (['companyName'] as const)
      : (['firstName', 'lastName'] as const);
  if (nameFields.some((field) => existing[field] !== values[field])) {
    throw new Error(
      `${key.toUpperCase()} ${values[key]} already belongs to the client "${existing.displayName}" (${existing.id}): change it in the app, then run again`,
    );
  }
  logger.log(`= client ${existing.displayName}`);
  return existing;
}

/** Found by client and title, among the cases of the lawyer who opened it. */
async function findOrCreateCase(
  app: INestApplicationContext,
  team: Team,
  demo: DemoCase,
  client: ClientView,
): Promise<CaseView> {
  const cases = app.get(CasesService);
  const opener = team[demo.lawyers[0]];
  const query = await toDto(ListCasesQueryDto, {
    client: client.id,
    status: 'ALL',
    limit: 100,
  });
  const existing = (await cases.list(opener, query)).data.find(
    ({ title }) => title === demo.title,
  );

  let kase: CaseView;
  if (existing) {
    logger.log(`= case ${existing.reference} ${demo.title}`);
    kase = await cases.findOne(opener, existing.id);
  } else {
    if (client.status === 'ARCHIVED') {
      throw new Error(
        `The client "${client.displayName}" is archived: restore it in the app, then run again`,
      );
    }
    kase = await cases.create(
      opener,
      await toDto(CreateCaseDto, {
        client: client.id,
        title: demo.title,
        type: demo.type,
        court: demo.court,
        opposingParty: demo.opposingParty,
        description: demo.description,
        assignedLawyers: demo.lawyers.map((key) => team[key].id),
        assignedAssistants: demo.assistant ? [team.assistant.id] : [],
      }),
    );
    logger.log(`+ case ${kase.reference} ${demo.title}`);
  }
  // OPEN = just created, or the previous run stopped right here. Any other status was chosen.
  if (kase.status !== 'OPEN') return kase;
  const status = demo.status === 'ARCHIVED' ? 'CLOSED' : demo.status;
  return cases.changeStatus(opener, kase.id, status);
}

/** Found by file name within the case. Returns the id of each file's document. */
async function seedDocuments(
  app: INestApplicationContext,
  actor: AuthUser,
  kase: CaseView,
  demo: DemoCase,
): Promise<Map<string, string>> {
  const documents = app.get(DocumentsService);
  const query = await toDto(ListDocumentsQueryDto, {
    case: kase.id,
    limit: 100,
  });
  const { data } = await documents.list(actor, query);
  const ids = new Map(data.map(({ originalName, id }) => [originalName, id]));

  for (const { file, title, tags } of demo.documents) {
    if (ids.has(file)) {
      logger.log(`  = document ${file}`);
      continue;
    }
    const buffer = await readFile(join(FILES_DIR, file));
    // No category: the AI chooses it, and the demo shows that.
    const dto = await toDto(UploadDocumentDto, { case: kase.id, title, tags });
    const created = await documents.upload(actor, dto, {
      originalname: file,
      size: buffer.length,
      buffer,
    });
    ids.set(file, created.id);
    logger.log(`  + document ${file}`);
  }
  return ids;
}

async function seedDeadlines(
  app: INestApplicationContext,
  actor: AuthUser,
  kase: CaseView,
  demo: DemoCase,
): Promise<void> {
  for (const { title, day } of demo.deadlines) {
    if (kase.deadlines.some((deadline) => deadline.title === title)) {
      logger.log(`  = deadline ${title}`);
      continue;
    }
    const dto = await toDto(CreateDeadlineDto, { title, dueDate: toDay(day) });
    await app.get(CaseDeadlinesService).add(actor, kase.id, dto);
    logger.log(`  + deadline ${title} (${dto.dueDate})`);
  }
}

/** Found by title, or for a hearing by its day: somebody may have added it from the document. */
async function seedEvents(
  app: INestApplicationContext,
  team: Team,
  kase: CaseView,
  demo: DemoCase,
  documentIds: Map<string, string>,
): Promise<void> {
  const events = app.get(EventsService);
  const lawyers = demo.lawyers.map((key) => team[key]);
  const opener = team[demo.lawyers[0]];
  const existing = await events.listForCase(opener, kase.id);
  for (const {
    title,
    type,
    day,
    start,
    end,
    location,
    sourceFile,
  } of demo.events) {
    const date = toDay(day);
    const found = existing.some(
      (event) =>
        event.title === title ||
        (type === 'HEARING' &&
          event.type === 'HEARING' &&
          dateToDay(event.start) === date),
    );
    if (found) {
      logger.log(`  = event ${title}`);
      continue;
    }
    const dto = await toDto(CreateEventDto, {
      title,
      type,
      start: `${date}T${start}:00Z`,
      ...(end && { end: `${date}T${end}:00Z` }),
      location,
      case: kase.id,
      ...(sourceFile && { sourceDocument: documentIds.get(sourceFile) }),
      participants: [
        ...lawyers.map(({ id }) => id),
        ...(demo.assistant ? [team.assistant.id] : []),
      ],
    });
    await events.create(opener, dto);
    logger.log(`  + event ${title} (${date} ${start})`);
  }
}

/** No HTTP request here, so nothing validates the values: same rules as main.ts, by hand. */
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
function toDto<T extends object>(
  metatype: Type<T>,
  values: object,
): Promise<T> {
  return pipe.transform(values, { type: 'body', metatype }) as Promise<T>;
}

try {
  await seedDemo();
} catch (error) {
  // The message only: enough to know what to fix, without a stack that hides it. For a refused
  // value, the details are in the response ("Bad Request Exception" says nothing).
  if (error instanceof HttpException)
    logger.error(JSON.stringify(error.getResponse()));
  else logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
