# 03 — Architecture & Conventions

## Stack (fixed)
| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router) + React + TypeScript, shadcn/ui + Tailwind CSS, shadcn Charts (Recharts) on the dashboard |
| Backend | NestJS + TypeScript (REST API) |
| Database | MongoDB Atlas free cluster + Mongoose (`@nestjs/mongoose`) |
| Vector store | MongoDB Atlas Vector Search (same cluster, `documentchunks` collection, queried with `$vectorSearch` through Mongoose) |
| LLM | NVIDIA API catalog (build.nvidia.com), OpenAI-compatible |
| Embeddings | Jina AI (`jina-embeddings-v3`, free key); NVIDIA is one env variable away (`EMBEDDING_PROVIDER`) |
| AI framework | LangChain.js (`@langchain/core`, `@langchain/openai`, `@langchain/textsplitters`) |
| File storage | Cloudinary (uploaded PDFs/DOCX stored as `raw` resources) |
| Hosting | Vercel (frontend), Render free web service (backend), MongoDB Atlas (DB) |
| Auth | `@nestjs/authentication` + `@nestjs/authorization` (Nest first-party), JWT signed with `@nestjs/jwt`, token in httpOnly cookie |

**Tenancy:** single firm. No `firmId` in the MVP. Keep all access logic in services so a `firmId` can be added later (roadmap).

## High-level architecture
```
Browser (Next.js on Vercel)
   │  same-origin calls to /api/*  (Next.js rewrite → backend)
   ▼
NestJS API (Render)
   ├── Auth / Users / Clients / Cases / Documents / Calendar / Notifications / Activity
   ├── AI module (LangChain.js) ──► NVIDIA API (chat completions)
   │                            └─► Jina API (embeddings)
   ├── Cloudinary (file storage)
   └── MongoDB Atlas (data + vector search index)
```

**Why the `/api` rewrite:** the frontend (`*.vercel.app`) and backend (`*.onrender.com`) are different sites, so a cookie set by the backend would be a third-party cookie, which browsers increasingly block. A Next.js rewrite (`/api/:path*` → `${BACKEND_URL}/:path*` in `next.config`) makes every API call same-origin, so the httpOnly auth cookie works.

## Repository structure (one repo)
```
mizan/
├── CLAUDE.md                    # rules + session routine for Claude Code (loads docs/02 and docs/04)
├── backend/                     # NestJS
│   └── src/
│       ├── main.ts
│       ├── app.module.ts
│       ├── config/              # env validation (@nestjs/config)
│       ├── common/              # shared DTOs (pagination), pipes (ParseObjectIdPipe), utils
│       └── modules/
│           ├── auth/            # login/logout/me, CookieJwtProvider
│           ├── users/           # schema, UsersService, UserPolicy, /users
│           ├── clients/
│           ├── cases/
│           ├── case-overview/   # GET /cases/:id/overview: next hearing, latest documents and activity, counts
│           ├── documents/       # upload, text extraction, keyword search, signed links, preview, extracted text
│           ├── storage/         # StorageService: Cloudinary (private raw files)
│           ├── ai/              # ai.service, document-analysis(.worker).ts, document-chunks(.service).ts, vector-index.ts, retrieval-embeddings.ts, rag.ts, case-recommendations.ts, tool-call-lists.ts, prompts/, chains/
│           ├── search/          # RetrievalService (access-filtered vector search, shared with the assistant), POST /search/semantic
│           ├── assistant/       # RAG chat: POST /assistant/chat, saved private conversations
│           ├── calendar/        # /events: hearings, meetings, reminders (+ case deadlines, read-only), /cases/:id/events
│           ├── dashboard/       # GET /dashboard?period=, built from the other services
│           ├── notifications/   # the bell: /notifications, NotificationScheduler (reminders)
│           ├── recommendations/ # POST /cases/:id/recommendations ("Analyse IA" on a case)
│           ├── access/          # CaseAccessService: which cases a user can see
│           └── activity/        # activity log (client history timeline)
│       └── seed/                # npm run seed (first admin), npm run seed:demo (demo data)
├── frontend/                    # Next.js
│   └── src/
│       ├── app/
│       │   ├── (auth)/login/
│       │   └── (dashboard)/     # tableau-de-bord, clients, dossiers, documents,
│       │                        # calendrier, assistant, utilisateurs (recherche: redirect)
│       ├── components/ui/       # shadcn
│       ├── components/          # feature components
│       ├── lib/                 # api client, utils, types
│       └── proxy.ts             # Next 16 "proxy" (ex-middleware): redirect to /login when no auth cookie
├── docs/                        # 01–04 project files, architecture diagram, screenshots, slides, demo-documents/
└── README.md
```
Routes and UI text are in **French**; code (variables, files, schemas, API paths) is in **English**.

## Data model (Mongoose schemas)
All schemas have `timestamps: true`.

**User**: `name`, `email` (unique, lowercase), `passwordHash` (`select: false`, only read by sign-in), `role: 'ADMIN'|'LAWYER'|'ASSISTANT'`, `isActive` (deactivate instead of delete)

**Client**: `type: 'PERSON'|'COMPANY'`, `firstName?`, `lastName?`, `companyName?`, `cin?`, `ice?`, `email?` (lowercase), `phone?`, `address?`, `city?`, `notes?`, `status: 'ACTIVE'|'ARCHIVED'`, `createdBy → User`
- **PERSON:** `firstName` + `lastName` required; `cin` (national ID card, e.g. `BE123456`) optional. **COMPANY:** `companyName` required; `ice` (15 digits) optional; `firstName` + `lastName` hold the optional legal representative. Separate first/last names because CIN cards and court documents split NOM / Prénom, and the AI can match parties more easily
- Display name (`displayName` in the API): `companyName` for a company, `firstName lastName` for a person
- `cin` only for persons, `companyName` and `ice` only for companies: changing the type removes the fields that no longer apply
- `cin` and `ice` are unique when set (partial unique indexes) → 409 "Un client avec ce CIN/cet ICE existe déjà"
- Archived clients are read-only (edit → 400) until restored. Shared across the firm: every role may create, edit, archive (`ClientPolicy.manage`)
- Update semantics: only fields sent change; `null` (or an empty string) clears a field. Cross-field rules are checked in `ClientsService` on the merged client, not in the update DTO
- Search `?q=`: every word must match one of first/last/company name, email, phone, CIN, ICE, city (so a name matches in either order); filters `?status=ACTIVE|ARCHIVED|ALL` (default `ACTIVE`) and `?type=`. A phone number is found however it is typed: `0612345678` finds `+212 6 12 34 56 78` (`common/utils/phone.ts`). `?cin=` and `?ice=` give the client with exactly that number: the form uses them to warn before saving

**Case** (Dossier): `reference` (unique, e.g. `DOS-2026-0001`), `title`, `description?`, `client → Client`, `assignedLawyers → User[]`, `assignedAssistants → User[]`, `type: 'CIVIL'|'COMMERCIAL'|'PENAL'|'FAMILY'|'LABOR'|'ADMINISTRATIVE'|'OTHER'`, `status: 'OPEN'|'IN_PROGRESS'|'AWAITING_HEARING'|'CLOSED'|'ARCHIVED'`, `previousStatus?`, `court?`, `opposingParty?`, `deadlines: [{ _id, title, dueDate, done, doneAt? }]`, `createdBy → User`
- **Reference:** `DOS-<year>-<NNNN>` from the **Counter** collection (`{ _id: 'case-2026', seq }`, atomic `$inc` with upsert): no duplicates when two cases are created at once; numbering restarts at 0001 each UTC year
- **Client:** must exist and be ACTIVE when the case is opened (400 otherwise); never changes afterwards
- **Assignees:** at least one lawyer; `assignedLawyers` must be LAWYER or ADMIN accounts, `assignedAssistants` ASSISTANT accounts. A lawyer who creates a case is added automatically and can't remove themselves. Only people **added** must be active: someone deactivated later stays assigned until removed on purpose (the form shows them as "inactif")
- **Status:** `PATCH /cases/:id/status` sets OPEN / IN_PROGRESS / AWAITING_HEARING / CLOSED. ARCHIVED only through `/archive`, which saves `previousStatus`; `/unarchive` restores it (OPEN if unknown). Archived = read-only, deadlines included (400); CLOSED stays editable
- **Writes are conditional:** the update filter repeats what was read (`status` not ARCHIVED, or the exact status read), so a concurrent change gives 409 "Le dossier vient d'être modifié…" instead of a lost update or a wrong history line
- Update semantics as for clients: only fields sent change, `null` clears an optional text field, nothing is logged when nothing changed
- List `GET /cases`: always `$and` of the access filter and the request filters (`status` = one status | `ONGOING` (default: all but CLOSED/ARCHIVED) | `ALL`, `client`, `type`, `lawyer`, `overdue=1` (at least one overdue deadline), `sort`, `openedFrom` / `openedTo` (days, both included), `q` on reference/title/court/opposing party). Items include `overdueCount` and `nextDeadline`
- Indexes: `reference` unique, `assignedLawyers`, `assignedAssistants`, `{ client, updatedAt }`, `{ status, updatedAt }`
- **Deadlines** are embedded (read with the case, covered by its access rule), max 100 per case. `dueDate` is a **calendar day**: the API takes and returns `YYYY-MM-DD` and stores it at **12:00 UTC**, so it shows as the same day in every time zone from UTC-12 to UTC+11. "Overdue" = not done and the day is before today (a deadline due today isn't overdue); "soon" = within 7 days. The frontend compares days in the browser's time zone (`lib/format.ts`); the list's `overdueCount` uses the server's UTC day, which is Morocco's day too since 20 Sept 2026 (permanent return to UTC+0). `done: true` sets `doneAt` (kept if sent twice), `done: false` clears it. Deadlines can be deleted (a mistyped one isn't worth archiving) and are not logged in the history

**Document** (class `LegalDocument`, collection `documents`; `Document` clashes with Mongoose's and the DOM's types): `title` (≤ 200), `originalName` (UTF-8, French and Arabic names kept), `fileType: 'PDF'|'DOCX'`, `mimeType` (from the detected type, not the browser's), `size`, `storageId` (Cloudinary public id `<CLOUDINARY_FOLDER>/documents/<docId>.pdf|docx`), `case → Case` (**required** in the MVP), `client → Client` (copied from the case), `uploadedBy → User`, `tags: string[]`, `category?: 'CONTRACT'|'JUDGMENT'|'PETITION'|'SUMMONS'|'REPORT'|'CORRESPONDENCE'|'ADMINISTRATIVE'|'INVOICE'|'OTHER'`, `processingStatus: 'UPLOADED'|'PROCESSING'|'READY'|'FAILED'`, `processingError?`, `extractedText` (`select: false`, never in lists), `textLength`
- **AI analysis** (Day 6, additive, no migration; filled when `READY`):
  - `language: 'fr'|'ar'|'other'`
  - `aiCategory`: the AI's choice, kept even when the user set `category`
  - `categoryConfidence` (0–1)
  - `summary` and `keyPoints: string[]`, in the document's language
  - `extractedDates: [{ date: 'YYYY-MM-DD', time?: 'HH:mm', label, suggestedEventType: 'HEARING'|'MEETING'|'DEADLINE'|'REMINDER' }]` (calendar days as text, no time zone)
  - `analysisTruncated`, `analyzedAt`
  - `frenchSummary?: { summary, keyPoints }`: the summary translated on demand, see "Summary in French"
- **Worker bookkeeping:** `processingStartedAt`, `processingRunId`, `processingAttempts` (see "Pipeline 1")
- **Search index** (Day 7, separate fields from the analysis, so the two never overwrite each other): `indexedAt` (set when every chunk is stored), `indexModel` (the model that made the vectors: the document is searchable only when it is the current one), `chunkCount`, `indexTruncated`, and the indexing queue's `indexRunId`, `indexStartedAt`, `indexRetryAt`, `indexAttempts` (see "Pipeline 2: indexing")
- **No `storageUrl`:** files are private on Cloudinary (`resource_type: 'raw'`, `type: 'private'`), so a stored URL would never open. `GET /documents/:id/file` checks access, then returns a link signed with `private_download_url` that expires after 5 minutes (`?download=1` makes it an attachment). A plain Cloudinary URL answers 401. Downloads are named `file.pdf` / `file.docx` (Cloudinary's signed links can't set the name; accepted)
- **Text extracted at upload** (`documents/text-extraction.ts`): `pdf-parse` v2 for PDF, `mammoth` for DOCX, whitespace collapsed, capped at 500k chars. A file that can't be read (corrupt, password-protected, a zip renamed `.docx`) → 400, nothing stored. A readable file with no text (a scan) → stored as `FAILED` "Aucun texte lisible (PDF scanné ?) : l'OCR n'est pas pris en charge". Otherwise `UPLOADED`, ready for the Day 6 pipeline
- **Known limitation (decided 20 Dec):** Arabic PDFs made by a browser or Word extract as reversed presentation forms (NFKC + reversing each line only partly fixes it), so their AI analysis is poor. No heuristic: Arabic DOCX extracts cleanly, the Arabic demo files are DOCX, and README/slides say "PDF arabe : utilisez DOCX (OCR sur la roadmap)"
- File checks: extension **and** magic bytes (`%PDF-` / `PK\x03\x04`) must agree (400 "Seuls les fichiers PDF et DOCX sont acceptés"); max 10 MB (multer limit → 413; Cloudinary free plan's raw limit; the Vercel rewrite passes bodies this big, checked with an 11 MB body); multer `defParamCharset: 'utf8'` keeps file names intact
- **Tags:** trimmed, spaces collapsed, lowercased (`fr`), deduplicated (`dto/tags.ts`); max 10 × 40 chars. The tag filter is an exact match
- **No text index.** Keyword search `?q=` (≤ 100 chars, ≤ 5 words) is a case-insensitive regex: every word must appear in `title`, `tags` or `extractedText`, as a substring, through `looseWordPattern` (`common/utils/mongo.ts`): `echeance` finds "Échéance", `اكتوبر` finds "أكتوبر" (alef/hamza, ya/alef maqsura, ha/ta marbuta folded). `$text` only matches whole words, so `جلسة` would never find `الجلسة` (Arabic attaches the article). Scanning `extractedText` is fine at firm scale; Atlas Search is the path if it grows. If a text index is ever added, set `language_override` to a field other than `language` (MongoDB would read `ar` as a text-search language and reject it)
- List `GET /documents`: `$and` of `{ case: { $in: getAccessibleCaseIds(user) } }` and the filters (`case`, `category`, `status`, `tag`, `analyzedFrom` (a day), `q`), newest first unless `sort` is given; items carry case reference/title/status, client name and uploader
- Indexes: `{ case, createdAt }`, `{ createdAt }`, `{ tags }`, `{ processingStatus, createdAt }` (the AI worker), `{ indexModel, createdAt }` (the indexing queue)
- `category` is chosen by the user or left empty ("À déterminer (par l'IA)"); the AI fills it only when it is still empty when the analysis ends, so the user's choice always wins. Editing (`PATCH`: title, category with `null` to clear, tags) is not logged in the history. Archived case = its documents are read-only (upload/edit/delete → 400) but can still be opened and downloaded
- **Delete** is a real delete (unlike clients and cases): the record first, then the Cloudinary file (best effort, logged on failure: a leftover file is only wasted space, a record without its file is a broken page), then its search chunks (best effort, logged: a leftover chunk never shows, see below), then a `DELETED` entry in the client history

**DocumentChunk** (`ai/schemas/document-chunk.schema.ts`, collection `documentchunks`, Day 7): `document → Document`, `case → Case` (ObjectIds, copied from the document: a document never changes case), `chunkIndex` (from 0), `text`, `embedding: number[]` (`EMBEDDING_DIMENSIONS` numbers, `select: false`)
- **Unique `{ document, chunkIndex }`:** indexing upserts on it, so a run done twice (a crash, two instances during a deploy) overwrites the same chunks instead of duplicating them
- **No title or client stored:** search results look the document up again, so a renamed title is never stale and chunks of a deleted document never show
- **Atlas Vector Search index** `chunk_vector_index` (`ai/vector-index.ts`): `embedding` (1024 dimensions, cosine), `case` and `document` as filter fields. Created by `scripts/create-vector-index.ts` (see "Deployment notes"). The backend logs a warning at startup when it is missing, has other dimensions or isn't queryable yet: `$vectorSearch` on a missing index returns **no results and no error**
- Size: 1024 doubles ≈ 8 KB per chunk, so the 500 MB free cluster holds roughly 50,000 chunks; a document is cut at 200 chunks (`indexTruncated`)

**Event** (`calendar/schemas/`, class `CalendarEvent`, collection `events`, Day 8): `title`, `type: 'HEARING'|'MEETING'|'REMINDER'`, `start`, `end?`, `location?`, `case? → Case`, `participants → User[]` (max 20), `reminderMinutesBefore?` (0 to 43,200 = 30 days; sent by the `NotificationScheduler`), `sourceDocument? → Document` (Day 9: the document whose date created the event), `createdBy → User`
- **`sourceDocument`:** must belong to the event's case and never changes. A HEARING created from a document on a day that already has a hearing in the case → 409: the convocation, the letter and the invoice often announce the same one. Created by hand, a second hearing stays possible
- **No `DEADLINE` type:** deadlines stay in their case; `GET /events` returns them next to the events, read-only
- **No `client`:** it's the case's client
- **`case` never changes:** moving an event would change who can see it. A wrong case = delete and create again
- **Times are instants with an offset** (`2027-01-21T09:30:00Z` or `+01:00`): without one the API answers 400 instead of guessing the time zone (`calendar/event-times.ts`, unit-tested). `end` after `start`, 31 days at most
- **Participants** being added must be active and, on a case event, have access to the case (400 with the name otherwise)
- Indexes: `{ case, start }`, `{ createdBy, start }`, `{ participants, start }`

**Notification** (`notifications/schemas/`, Day 9): `user → User`, `type: 'EVENT_REMINDER'|'DEADLINE_REMINDER'|'DOCUMENT_READY'|'DOCUMENT_FAILED'`, `key`, `entityId` (the event, deadline or document), `case? → Case`, `details: { title, eventType?, start?, dueDate? }`, `readAt?`, `createdAt`
- **Facts, not a sentence:** the frontend writes the French text when the bell opens, so "demain" becomes "aujourd'hui" the next day
- **Unique `{ user, key }`:** the same reminder is never sent twice, even with two instances during a Render deploy. The key holds the date (`event:<id>:<start>:<minutes>`), so a moved hearing is announced again
- **Removed by MongoDB after 60 days** (TTL index on `createdAt`)
- Other indexes: `{ user, createdAt }`, `{ entityId }`

**ActivityLog**: `entityType: 'CLIENT'|'CASE'|'DOCUMENT'|'EVENT'`, `entityId`, `action: 'CREATED'|'UPDATED'|'ARCHIVED'|'UNARCHIVED'|'STATUS_CHANGED'|'CASE_OPENED'|'DOCUMENT_ADDED'|'DELETED'`, `user → User`, `client?` (the client whose timeline shows the entry), `case?`, `details?: { fields?, from?, to?, label? }` (typed sub-document; the frontend turns it into French text) — powers "client history"
- Written only by feature services through `ActivityService.log()` (`modules/activity/`, exported to other modules); no API to edit or delete entries. `log()` never throws: a failed write is logged and the user's change still succeeds (no transaction, accepted for the MVP)
- `UPDATED` entries list the changed field names in `details.fields`; nothing is logged when nothing changed. Archive/restore log only when the status really changes
- Read with `GET /clients/:id/history` → `ActivityService.listForClient(clientId, page, accessibleCaseIds)`: filter `{ client: id, $or: [{ case: null }, { case: { $in: accessibleCaseIds } }] }`, newest first, paginated, user name populated. The IDs come from `CaseAccessService.getAccessibleCaseIds` (every case for an admin), so one code path serves every role and a reader never sees an entry about a case they can't open
- Cases write entries with the client's id plus `case` (`CASE_OPENED`, `UPDATED` with fields, `STATUS_CHANGED` from/to, `ARCHIVED`, `UNARCHIVED` with the restored status; `details.label` = reference). Documents log `DOCUMENT_ADDED` and `DELETED` (`entityType: 'DOCUMENT'`, `details.label` = title) with the same `client` + `case`. Entries return `caseId`: case entries link to the case, `DOCUMENT_ADDED` links to `/documents/:id` (a document deleted later lands on "Document introuvable"), `DELETED` has no link

**ChatConversation** (`assistant/schemas/`, Day 8): `user → User`, `title` (first question, shortened to 80), `caseFilter? → Case` (chosen with the first question, never changed), `exchanges: [{ _id, question, answer, sources: [{ number, document, chunkIndex, title }], cases: Case[], feedback?: 'UP'|'DOWN', askedAt }]` (max 50)
- **A question and its answer are one record**, saved together once the answer is there: a failed answer leaves nothing behind
- **Private:** every query filters on `user`; anyone else, admin included, gets 404 "Conversation introuvable". Real delete by its author
- **`feedback`** ("Réponse utile" / "pas utile") is as private as the conversation: nobody else sees it, nothing uses it yet
- **`cases`** = the cases of every passage the AI read, cited or not. If the user loses access to one of them, the answer is hidden (`hidden: true`, the question stays) and is no longer given back to the AI (`assistant/conversation-access.ts`, unit-tested). Access given back → visible again
- **No passage text stored:** sources are looked up on each read (current title, case, passage from `documentchunks`). A deleted document shows its old title, marked deleted, without the passage. The answer's own text stays until the user deletes the conversation
- Index `{ user, updatedAt }`

**Document categories (French labels):** Contrat, Jugement / Décision, Requête / Assignation, Convocation, Procès-verbal, Correspondance, Pièce administrative, Facture, Autre

## Auth & security
- **Packages:** `@nestjs/authentication` (global auth guard, `@Public()`, `@CurrentUser()`, `PasswordHasher`, `AuthenticationContext`) and `@nestjs/authorization` (global guard, policies, `@Can()`). `AuthenticationModule` is imported **before** `AuthorizationModule` in `app.module.ts` (guard order).
- Passwords hashed with the package's `PasswordHasher` (scrypt). Sign-in always runs the hash check, even for an unknown email, so timing doesn't reveal which accounts exist; wrong email and wrong password get the same 401.
- `POST /auth/login` signs a JWT (payload: `sub` only) with `@nestjs/jwt` (`JWT_SECRET`, 32+ chars) and sets it in the **`mizan_token`** cookie: **httpOnly, SameSite=Lax, Secure in production**, 1-day expiry, no refresh tokens. `POST /auth/logout` clears it; `GET /auth/me` returns the current user.
- `CookieJwtProvider` (`modules/auth/`) reads the cookie, verifies the JWT and **reloads the user from MongoDB on every request** (`findActiveById`): a deactivated user or a role change takes effect at once; the role is never read from the token.
- **Deny by default:** every route needs a signed-in user unless `@Public()` (login, logout, `/health`), and must declare a check: `@Can(Policy, 'ability')` or `@Can.Anyone()`. The startup log lists any route that declares none.
- Policies live next to their feature (`users/users.policy.ts`: `UserPolicy.manage` = admin only). Record-level checks (e.g. case access) go in services with `AuthorizationService.authorize()`.
- Login is rate-limited (`@nestjs/throttler`, 5/min) with `ThrottlerGuard` on that route only. Tries are counted **per email** (`auth/login-tracker.ts`, IP only as a fallback): behind the Vercel rewrite, `req.ip` is a Vercel server IP that changes between requests, and Vercel's forwarded-IP headers can be faked by anyone calling the public Render URL. Trade-off: wrong passwords for someone's email can block that account's login for up to a minute.
- No public sign-up: the admin creates accounts in `/utilisateurs`; `npm run seed` creates the first admin from `SEED_ADMIN_*`. An admin can't deactivate themselves or drop their own admin role.
- Frontend: `proxy.ts` only checks that the cookie exists (redirects to `/login?next=…`); the backend does the real verification. `lib/api.ts` turns a 401 into logout + redirect to `/login`.
- **Case access (one place):** `CaseAccessService` (`modules/access/`) returns all case IDs for an admin, and for lawyers/assistants the cases where they are in `assignedLawyers` or `assignedAssistants`. Every service that returns cases, documents, deadlines, events, search or AI results uses it. Never trust a case ID sent by the client without checking it.
  - `caseFilter(user)`: the rule as a Mongo filter on `cases` (`{}` for an admin), combined with `$and` with any request filter
  - `getAccessibleCaseIds(user)`: the IDs, for queries on other collections (client history, documents; events and RAG later)
  - `findAccessible(user, caseId)`: the case or **404 "Dossier introuvable"**, the same answer as for a case that doesn't exist, so nobody can probe which cases exist
  - `AccessModule` registers the Case model itself and doesn't import `CasesModule` (no circular import)
- **`CasePolicy`** (`cases/cases.policy.ts`): `create` = ADMIN or LAWYER (route check). Record abilities, checked in the services with `AuthorizationService.authorize()` **after** the 404 check, so the order is always 404 → 403: `edit` and `changeStatus` (incl. archive) = admin or an assigned lawyer; `manageDeadlines` and `manageDocuments` (upload, edit) = admin or anyone assigned (assistants too); `deleteDocuments` = admin or an assigned lawyer. `GET /cases/:id` returns `permissions: { edit, changeStatus, manageDeadlines, manageDocuments, manageEvents }` and `GET /documents/:id` returns `permissions: { edit, delete, reanalyze }` (`reanalyze` = `edit` and the analysis FAILED on a document with text), from `AuthorizationService.can()`, so the UI shows buttons without repeating the rules
  - `@nestjs/authorization` finds `@Policy()` classes app-wide, so `DocumentsService` calls `authorize(CasePolicy, …)` without importing `CasesModule`
  - A document of a case the user can't access answers **404 "Document introuvable"**, like a missing one; then 403; then 400 if the case is archived
- **Events** (`EventsService.visibleFilter`):
  - with a case: visible to the people who can access the case, and nobody else, not even its creator or a participant who left the case. Everyone on the case edits and deletes (`CasePolicy.manageEvents`, assistants too); read-only when the case is archived
  - without a case: the creator, the participants and admins see it; the creator and admins edit and delete (`EventPolicy.manage`)
  - always 404 → 403 → 400 archived. Changes to case events appear on the client's timeline (`entityType: 'EVENT'`)
- **Dashboard:** no query of its own, each feature service applies its access rule, so every role gets figures and charts about its own cases. Only the workload per lawyer needs `DashboardPolicy.viewWorkload` (admin); it is left out of the answer for everyone else
- **Notifications:** every query filters on the user (someone else's → 404), and one about a case is hidden while the user can't access that case
- **Search and RAG respect permissions:** `$vectorSearch` always has `filter: { case: { $in: <the user's accessible case IDs> } }` (or the one case picked, after `findAccessible`). The filter runs inside the vector search, before the top results are chosen, so another case's chunks can neither show nor push the user's results out of the list. The documents are then looked up again with the same case filter
- Global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`), DTOs with class-validator
- `helmet`, CORS limited to the frontend URL, `@nestjs/throttler` on login and AI endpoints. AI endpoints are keyed on the **user id** (`common/utils/user-tracker.ts`), for the same reason as login: behind the Vercel rewrite the IP changes on every request. `POST /documents/:id/analyze`: 10/min per user; `POST /search/semantic`: 20/min per user; `POST /assistant/chat`: 10/min per user; `POST /cases/:id/recommendations`: 5/min per user
- **AI and confidentiality:** document text (up to 12,000 characters per document) is sent to NVIDIA's free API catalog, a third party. Accepted for the MVP because the app holds **demo data only** (fictional documents). The same goes for embeddings (Day 7): the **whole** text of every document (up to 200 chunks) and every search question go to **Jina's** embedding API, a second third party (since 22 Dec; NVIDIA's before). A real firm would need a self-hosted or contracted model (professional secrecy); this is on the roadmap slide. Logs carry document ids and error reasons only, never document text, titles or search questions. The search question travels in a `POST` body, never in a URL, so it stays out of the Vercel and Render access logs and the browser history
- AI output is shown as plain text (React escapes it; no markdown, no `dangerouslySetInnerHTML`), always with "Généré par IA, à vérifier"
- Upload limits: PDF/DOCX only (extension + magic bytes), max 10 MB, one file, 20 fields
- Uploaded files are private on Cloudinary; only 5-minute signed links leave the backend, after the access check
- Secrets only in env vars; `.env.example` in both apps

## AI design
**One module, one service, built on LangChain.js.** All model calls go through `AiService` (backend only). LangChain provides the building blocks; keep chains simple (no agents in the MVP).

| Need | LangChain piece |
|---|---|
| Chat model | `ChatOpenAI` (`@langchain/openai`) with `configuration: { baseURL: NVIDIA_BASE_URL, apiKey: NVIDIA_API_KEY }`, `model: LLM_MODEL` |
| Embeddings | Custom `RetrievalEmbeddings` class, Jina or NVIDIA (see below) |
| Chunking | `RecursiveCharacterTextSplitter` (`@langchain/textsplitters`) |
| Vector store + retriever | **Not LangChain:** our own `$vectorSearch` query on the Mongoose `DocumentChunk` model (`DocumentChunksService.search`). `@langchain/mongodb` 1.3 depends on the `mongodb` 6 driver while Mongoose 9 uses `mongodb` 7: it would need a second driver and connection, or a type cast. The search page and the RAG chat share it through `RetrievalService` |
| Prompts | `ChatPromptTemplate` (`@langchain/core/prompts`), one file per task in `ai/prompts/` |
| Structured JSON | `model.withStructuredOutput(zodSchema)`; fallback: `JsonOutputParser` + zod validation + one retry, if the chosen model doesn't support tool calling / JSON mode |
| Chains | LCEL (`prompt.pipe(model).pipe(parser)`, `RunnableSequence`) in `ai/chains/` |

`AiService` (`ai/ai.service.ts`) exposes:
- `generateJson<T>(prompt, zodSchema, input, name, mode?)` (Day 6): LCEL `prompt.pipe(model.withStructuredOutput(schema, { method: 'functionCalling' }))`, validated with zod. Errors become an `AiError` with a reason: `RATE_LIMIT` (429), `TIMEOUT`, `INVALID_OUTPUT` (no valid tool call), `UNAVAILABLE` (anything else, with the HTTP status, e.g. `UNAVAILABLE (401)` for a wrong key). The message never contains the prompt or the output
  - **Two modes** (Day 9): `'background'` (default, the worker: limits below) and `'interactive'` (someone is waiting: 45 s per model, no retry, 2,000 tokens at most, so 90 s for both models, under Vercel's 120 s)
  - **Repair** (`ai/tool-call-lists.ts`, Day 9, unit-tested): Nemotron Super sometimes sends its first list as text that also holds the fields after it (`"nextSteps": "[…], \"risks\": […]}"`), about one answer in three on some cases. The fields are put back, then the answer is checked with zod again; `INVALID_OUTPUT` if it still doesn't match
- **Two LLMs** (22 Dec): every call tries `LLM_MODEL`, then `LLM_FALLBACK_MODEL` if it fails for any reason (`withFallback`; each failure is logged with the model and the reason). NVIDIA's free models go down one at a time
- `ChatOpenAI` settings: `temperature: 0`, `timeout: 60 s`, `maxRetries: 1` (timeouts, 429 and 5xx), reasoning off (`modelKwargs: { chat_template_kwargs: { enable_thinking: false } }`). At most 4 × 60 s = 4 min per call, both models included
- `embedPassages(texts)` and `embedQuery(text)` (Day 7): `RetrievalEmbeddings` in passage / query mode. Errors become `AiError` like the LLM's; the vectors are checked (count, `EMBEDDING_DIMENSIONS` finite numbers each), anything else is `INVALID_OUTPUT`, because a wrong vector would break the index silently. Two settings: indexing is patient (30 s per request, 4 retries with backoff); a search question gets 10 s and 1 retry (~20 s at most), because someone is waiting
- `generateText(prompt, input)` (Day 8): free text for the chat, LCEL `prompt.pipe(model).pipe(StringOutputParser)`. Someone is waiting and Vercel gives up after 120 s, so: 25 s and no retry per model, then the backup; 1,500 tokens at most

**`RetrievalEmbeddings`** (`ai/retrieval-embeddings.ts`): extends `Embeddings` from `@langchain/core/embeddings`. Retrieval models embed a document passage and a search question differently, and need to be told which one they get; the standard `OpenAIEmbeddings` doesn't send that. One class for both providers (`PROVIDERS` holds the URL, the default model and the extra body fields of each):
| | Jina (used) | NVIDIA |
|---|---|---|
| `embedDocuments` (indexing) | `task: 'retrieval.passage'` | `input_type: 'passage'` |
| `embedQuery` (searching) | `task: 'retrieval.query'` | `input_type: 'query'` |

- Batches of 32 texts; 429, 5xx and timeouts are retried by LangChain's `AsyncCaller`, other 4xx are not; each request has a timeout (`AbortSignal.timeout`), so a hung call can't block the worker
- **Switching provider or model:** `AiService.embeddingId` (e.g. `jina-embeddings-v3@1024`) is stored on every indexed document (`indexModel`). Vectors of two models can't be compared, so documents with another value are hidden from the search and indexed again by the worker. Only env vars change; the vector index stays, as long as the dimensions do

**Docs:** LangChain.js changes quickly and many tutorials are outdated. Follow the current official LangChain.js docs for import paths.

**Config (env):** `NVIDIA_API_KEY` (required from Day 6), `NVIDIA_BASE_URL` (default `https://integrate.api.nvidia.com/v1`), `LLM_MODEL` (default `nvidia/nemotron-3.5-super-vl-120b-a12b`), `LLM_FALLBACK_MODEL` (default `nvidia/nemotron-3.5-lightning-30b-a3b`), `EMBEDDING_PROVIDER` (`nvidia` by default, `jina` in use), `JINA_API_KEY` (required with `jina`), `EMBEDDING_MODEL` (default: the provider's, `jina-embeddings-v3` or `nvidia/nemotron-3.5-embed-1b`), `EMBEDDING_DIMENSIONS` (default `1024`, 256–4096; must match the vector index). The backend refuses to start when the Jina key is missing or the model isn't the provider's
- Free endpoints have usage limits: never re-process a document that is already `READY`, keep test runs small, and handle 429 errors with a clear message.

**Chosen models (Day 1 spike, 17 Dec 2026, `backend/scripts/ai-spike.ts`; LLM and embeddings changed on 22 Dec):**
| Env var | Value | Why |
|---|---|---|
| `LLM_MODEL` | `nvidia/nemotron-3.5-super-vl-120b-a12b` | 8/8 demo documents right (category, language, both hearings with their times), 6–15 s each; chat answers in 2–4 s with sources cited. Replaced `qwen/qwen4-35b-a3b`, which stopped answering on 22 Dec |
| `LLM_FALLBACK_MODEL` | `nvidia/nemotron-3.5-lightning-30b-a3b` | 8/8 categories and both hearings too, 3–9 s each, but less precise (see below): a backup only |
| `EMBEDDING_PROVIDER` / `EMBEDDING_MODEL` | `jina` / `jina-embeddings-v3` | Works across FR and AR both ways, 1024 dimensions like the index, ~1 s per short document, 10 million free tokens. Replaced `nvidia/nemotron-3.5-embed-1b` (4/4 retrievals in the spike), down since 21 Dec |
| `EMBEDDING_DIMENSIONS` | `1024` | Both providers support a `dimensions` parameter; in the spike 1024 scored the same as NVIDIA's default 2048 at half the storage (Atlas free tier = 500 MB) |

- **Structured output:** `withStructuredOutput(zodSchema, { method: 'functionCalling' })` works with the chosen LLM. The `JsonOutputParser` fallback also works but isn't needed.
- **LLM switch (22 Dec):** Qwen timed out on every call (75–110 s, even for one word), reasoning on or off; GLM, MiniMax and Nemotron Bolt didn't answer either. Nemotron Super with reasoning off passed the 8 demo files. The backup made mistakes Super didn't: a wrong total in a chat answer (89,400 for 90,350 DH), the plaintiff called defendant in an Arabic summary, one hearing without its time.
- **Reasoning must stay off:** with it on, Nemotron Lightning took up to 95 s, and once spent its whole answer on reasoning and returned nothing.
- `RetrievalEmbeddings` sends `dimensions` to the API, so the vector index must use the same value. Changing it means recreating the index; the worker then re-embeds every document.
- **Latency of Qwen (20 Dec, Day 6; replaced since):** the free endpoint was much slower than in the spike: 15–165 s per short demo document (~5–8 tokens/s, queueing). Qwen reasons before answering (about half of the output tokens); turning reasoning off (`chat_template_kwargs: { enable_thinking: false }`) didn't make a single test call faster, and the backup model was no faster that day (one timeout).
- **Prompt check with Qwen (20 Dec):** with the Day 6 prompt, Qwen classified all 8 demo documents correctly (confidence 0.93–0.97) and found both hearings with their times. Before the rule "reprends les termes juridiques exacts", it turned "الجلسة العلنية" into a wrong word; after it, the Arabic summary was correct.
- Not available to this API key (404): `google/gemma-3-12b-it`, `nvidia/llama-3.2-nv-embedqa-1b-v1`, `nvidia/nv-embedqa-mistral-7b-v2`. `nvidia/nemotron-3.5-embed-8b` worked but was no better, ~9× slower, and has 4096 dims.
- **Embedding outage (21 Dec, Day 7):** from ~17:20, `nemotron-3.5-embed-1b` and `-8b` answered `400 "DEGRADED function cannot be invoked"` or hung for 60 s; the 5 other embedding models listed (`embed-qa-4`, `llama-3.2-nemoretriever-1b-vlm-embed-v1`, `llama-3.2-nv-embedqa-1b-v1`, `nv-embedqa-mistral-7b-v2`, `snowflake/arctic-embed-l`) answer 404 for this key, so **there is no NVIDIA fallback for embeddings**. Still down on 22 Dec, so embeddings moved to **Jina** (the LLM stays on NVIDIA)
- **Jina, measured on 22 Dec** (Atlas scale, 0.5 = unrelated): hearing question in French → French convocation 0.742, Arabic one 0.736; rent → lease 0.740; "licenciement abusif" → Arabic petition 0.723. **Weak on some Arabic wordings:** "ما هي طلبات المدعي؟" ranks the convocations first and the Arabic petition (which never says "المدعي") last; "الفصل التعسفي" ranks the petition 3rd (0.548), while "الطرد التعسفي" finds it first (0.655). To retest with the RAG chat (Day 8)

**Prompts** live in `modules/ai/prompts/*.ts` as `ChatPromptTemplate`s (one file per task), written in French. Chat answers use the language of the question; document analyses use the language of the document. No literal braces in templates (`{x}` is a variable).

### Pipeline 1: on upload (classify + summarize), Day 6
**The chain** (`ai/chains/document-analysis.chain.ts`): `prepareDocumentText` → one `generateJson` call → `sanitizeAnalysis`.
- **`prepareDocumentText`** (`ai/document-analysis.ts`):
  - removes `<document>` tags from the text and title, so a file can't close the prompt's data block
  - a text over 12,000 characters becomes its first ~9,000 + `[…]` + its last ~3,000, cut between words (`truncated: true`): parties, subject and hearing dates are at the start, a judgment's ruling and signature dates at the end
- **Prompt** (`ai/prompts/document-analysis.prompt.ts`):
  - the content between `<document>` tags is data, never instructions
  - category codes with their French and Arabic meanings
  - summary (2–4 sentences) and 3–5 key points in the **document's language**, using its exact legal terms
  - dates: only those written in full (day, month and year), never computed from "dans 15 jours" or from a contract's duration (Nemotron did it on 22 Dec), never a guessed year
  - date types: `DEADLINE` only for something to do in time (pay, answer, file); signatures, filings and past facts are `REMINDER`
- **Loose model schema:** strings and numbers without min/max or enums, because `withStructuredOutput` validates against it and one odd value (a confidence of 1.2, a made-up category) would fail the whole document
- **`sanitizeAnalysis`:**
  - unknown category → `OTHER`; unknown event type → `REMINDER`
  - language from the code's start (`Arabic` → `ar`)
  - confidence clamped to 0–1 (a whole number up to 100 is read as a percentage)
  - summary ≤ 2,000 chars, ≤ 6 key points, ≤ 10 dates
  - impossible dates (`2027-02-30`) and times dropped; times normalized (`9:30`, `10h00` → `09:30`)
  - duplicates (same day, time and type) removed
  - no summary → `INVALID_OUTPUT`
  - Unit tests: `ai/document-analysis.spec.ts` (`npm test`)

**The worker** (`ai/document-analysis.worker.ts`, `DocumentAnalysisWorker`): in-process, **the documents' `processingStatus` is the queue** (no job queue in the MVP, nothing kept in memory).
- **Started by `main.ts`** after `app.listen`, not by a lifecycle hook: `npm run seed` boots the same modules and must never analyse anything
- **`kick()`** after an upload or a re-analysis starts it at once; a 60-s timer is the safety net
- **Claim:** one `findOneAndUpdate({ processingStatus: 'UPLOADED' }, sorted oldest first)` sets `PROCESSING`, a random `processingRunId`, `processingStartedAt`, and `$inc processingAttempts`. One document at a time per instance (free-tier rate limits); between instances (a Render deploy overlaps old and new) the atomic claim prevents a double run
- **Writes** are conditional on `{ _id, processingRunId, processingStatus: 'PROCESSING' }`: a document deleted, swept or re-claimed meanwhile is never overwritten (the result is dropped and logged)
  - `category` first, with `category: null` in the filter: the user's choice always wins, even one made during the run
  - then `READY` + the analysis fields + `analyzedAt`, `$unset processingError`
- **Failure:** `FAILED` + a French `processingError`
  - 429: "Le service d'IA est saturé. Relancez l'analyse dans quelques minutes."
  - anything else: "L'analyse IA a échoué. Relancez-la dans un instant."
- **Sweep** on each tick: `PROCESSING` for more than **10 minutes** (above the longest live run, 4 × 60 s) goes back to `UPLOADED`, or `FAILED` "L'analyse n'a pas pu aboutir…" once `processingAttempts ≥ 3`
- **Shutdown:** `beforeApplicationShutdown` (before Mongoose closes) stops the timer and gives the current document back (`UPLOADED`, attempt not counted). Windows can't send SIGTERM, so this was only testable on Render; the sweep covers a crash either way
- **Re-analysis:** `POST /documents/:id/analyze`
  - only a `FAILED` document with text; a `READY` analysis is never redone (free quota)
  - checks: 404 → 403 `manageDocuments` → 400 archived case
  - a conditional update, so a double click gets 400
  - resets `processingAttempts`, then `kick()`
- **API:** `GET /documents/:id` returns `analysis` (null until `READY`: language, the AI's category and confidence, summary, key points, dates, `truncated`, `analyzedAt`) and `permissions.reanalyze`
- **Frontend:**
  - the document page reloads every 3 s while `UPLOADED`/`PROCESSING`
  - the lists (and a case's Documents tab) reload every 5 s while a visible row is pending
  - both are quiet, paused while the tab is hidden, and stop after 3 minutes

**Day 7: the same worker also indexes documents for semantic search** (see "Pipeline 2: indexing").

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant D as DocumentsService
    participant W as DocumentAnalysisWorker
    participant AI as AiService (NVIDIA)
    participant DB as MongoDB

    U->>D: POST /documents (file)
    D->>DB: create the document, UPLOADED
    D->>W: kick()
    D-->>U: 201 DocumentView, analysis null
    W->>DB: findOneAndUpdate oldest UPLOADED to PROCESSING, runId, attempts + 1
    W->>AI: generateJson(prompt, start + end of the text)
    AI-->>W: language, category, summary, key points, dates
    W->>W: sanitizeAnalysis
    W->>DB: set category where runId matches AND category is empty
    W->>DB: READY + analysis where runId matches AND still PROCESSING
    alt deleted or taken over meanwhile
        W->>W: nothing matched, result dropped
    end
    loop every 3 s while UPLOADED or PROCESSING
        U->>D: GET /documents/:id
    end
    D-->>U: READY, analysis filled
```

### Pipeline 2: indexing (Day 7)
A second queue in `DocumentAnalysisWorker`, with the same claim pattern as the analysis. **Analysis first:** the worker drains `UPLOADED` documents, then indexes one document, then looks for new uploads again.
- **Waiting for the index:** a document with text (`textLength > 0`) whose analysis is over (`READY`, or `FAILED`: still searchable when the LLM is down) and `indexModel` different from the current model, or missing. Documents from before Day 7 match too, so they were indexed on the first start (no backfill script), and so does every document after a switch of model
- **Claim:** `findOneAndUpdate` sets `indexRunId` + `indexStartedAt`, `$inc indexAttempts`; skipped while `indexRetryAt` is in the future, while a claim is younger than 10 minutes, or after 3 counted attempts
- **Run** (`ai/document-chunks.ts`, `DocumentChunksService`):
  1. `splitIntoChunks`: `RecursiveCharacterTextSplitter`, 1,000 characters, 150 overlap; separators: paragraphs, lines, French and Arabic sentence ends (`. ? ! ؟ ; ؛ , ،`), words. The splitter puts a sentence's full stop at the start of the next piece, so leading punctuation is stripped (cleaner excerpts); pieces with no letter or digit are dropped; at most 200 chunks (`MAX_CHUNKS`). Unit tests: `ai/document-chunks.spec.ts`
  2. `embedPassages` in batches of 32
  3. upsert every chunk on `(document, chunkIndex)`, then delete chunks past the new count
  4. In the background, so the next document doesn't wait: ask the vector search for the document's last chunk every second until it finds it (Atlas adds new chunks to its index about 10 s after they are written; 45 s at most). Until then the document counts as "pending", and the search and the assistant say so
  5. `indexedAt`, `indexModel`, `chunkCount`, `indexTruncated`, and `indexAttempts` back to 0, conditional on the run id
  6. nothing matched: if the document was deleted meanwhile, its chunks are removed (`DocumentsService.remove` may have deleted them before they were written)
- **Failures** (decided after a real NVIDIA outage on 21 Dec, where the embedding API answered **400 "DEGRADED function cannot be invoked"** for hours, which LangChain doesn't retry):
  - an AI service error (`UNAVAILABLE`, `RATE_LIMIT`, `TIMEOUT`): `indexRetryAt` = now + 10 min and the attempt is **not** counted, so an outage never marks documents as failed for good
  - unusable vectors (`INVALID_OUTPUT`), a database error or a crash: counted; after 3 the document isn't tried again (logged)
  - after any failure, indexing pauses until the next 60-s tick: an outage costs about one call a minute, not one per document
- **Shutdown:** `beforeApplicationShutdown` drops the current indexing claim (attempt not counted), like the analysis
- **Delete:** `DELETE /documents/:id` removes the chunks after the file
- **Leftover chunks:** at startup the worker removes the chunks of documents that no longer exist (the process died while writing the chunks of a document deleted at that moment). They never show in a search, but a deleted document's text must not stay in the database
- `GET /documents/:id` returns `searchIndex: { indexedAt, chunkCount, truncated } | null`; the document page says "Indexé pour la recherche · N passages" or "Pas encore indexé…"
- Tools: `scripts/index-status.ts` (read-only: each document's queue state, chunk count, orphan chunks); `scripts/search-files.ts` (semantic search over local files without the database, prints cosine and Atlas scores)

### Summary in French (UX batch 3)
`POST /documents/:id/french-summary` (10/min per user) translates the summary and key points of a document that isn't in French.
- **From the summary, not from the document:** both versions say the same thing, and one short call is enough (5 to 12 s)
- **Stored once** (`frenchSummary`), so the next reader gets it at once. 400 for a French document or one without an analysis; 503 / 429 when the AI fails, nothing stored
- **Refused when a key point is missing or added** (`ai/chains/french-summary.chain.ts`): it would look like a complete translation. Company names stay in Arabic, between quotation marks

### Pipeline 2: semantic search (Day 7) & RAG chat (Day 8)
**One retrieval path** (Day 8): `RetrievalService.retrieve(user, question, { caseId?, limit })` does steps 1 to 4 below for the search page **and** the assistant. It takes the user, not case IDs, so it can't be called without the access check. It throws `AiError`; each caller writes its own French message.

**Semantic search** (`modules/search/`, `POST /search/semantic`, body `{ q, case? }`, page `/assistant?mode=passages`):
1. `q`: trimmed, spaces collapsed, 2–500 characters; `case`: optional ObjectId → `findAccessible` (404 if not the user's). Without it: `getAccessibleCaseIds`; no case → empty answer, no AI call
2. `embedQuery(q)` (query mode). An AI error answers **503** "La recherche IA est indisponible pour le moment. Réessayez dans un instant." or **429** "Le service d'IA est saturé…"; the log line has the reason only, never the question
3. `$vectorSearch` on `chunk_vector_index`: 30 chunks, `numCandidates` 300, `filter: { case: { $in } }`, score = `vectorSearchScore`. **Atlas reports `(1 + cosine) / 2`** for a cosine index (0.5 = unrelated)
4. the documents are looked up again with the same case filter and the current `indexModel` (titles current; deleted documents and vectors of another model dropped), with case and client
5. `groupSearchResults` (`search/search-results.ts`, unit-tested): by document, best first, at most 10 documents × 3 excerpts; documents scoring more than 0.10 below the best one are left out (`MAX_SCORE_GAP`)
   - `focusPassage` (`search/passage-focus.ts`, unit-tested) then says which ~300 characters to show and what to highlight: the question's words (accents, plurals and Arabic articles ignored) and, when it asks for one, the dates, times or amounts. No AI call. A passage in another language than the question can only match on dates and amounts; without a match its first lines are shown
6. answer `{ results: [{ document, case, client, score, excerpts: [{ chunkIndex, text, score, focus, matches }] }], weakMatch, pendingCount }`; `weakMatch` = the best score is under 0.60 (`WEAK_SCORE`): the page warns, nothing is hidden; `pendingCount` = searched documents with text not indexed yet (the page says they can't appear yet)
- **No minimum score, on purpose:** measured on the demo files, right answers score 0.55–0.77 and subjects found in no document up to 0.62 ("testament" 0.616, while the right answer to "audience" is 0.590). Any fixed limit would hide good results. Known limit: some unrelated words get no warning

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant S as SearchService + RetrievalService
    participant X as CaseAccessService
    participant AI as AiService (Jina)
    participant C as DocumentChunksService
    participant DB as MongoDB Atlas

    U->>S: POST /search/semantic with q, case optional
    S->>X: findAccessible(case) or getAccessibleCaseIds
    X-->>U: 404 if the case isn't the user's
    S->>AI: embedQuery(q), query mode
    AI-->>U: 503 or 429 in French if the embedding API fails
    S->>C: search(vector, caseIds, 30)
    C->>DB: $vectorSearch with filter case in caseIds
    DB-->>S: 30 chunks with scores
    S->>DB: documents of those chunks, case in caseIds, with case and client
    S->>S: group by document, 10 x 3 excerpts, drop far results
    S-->>U: 200 results, weakMatch, pendingCount
```

**RAG chat** (Day 8): **one global assistant page** ("Assistant IA", route `/assistant`) with a conversation list on the side and an optional case filter dropdown ("Tous mes dossiers" or one case).

1. **Search:** `RetrievalService.retrieve` (access-checked). For a follow-up, two searches: the question alone, and the previous question + this one (`searchQueries`), because "Et dans quelle salle ?" finds nothing alone
2. **Passages:** `selectPassages` takes the best of each search in turn, without repeating a passage or a text (copies of one file): 12
   - **Neighbours** (`addNeighbours`, 23 Dec): the passage just before and after each one is read too, 24 at most, each document in reading order. Without them, a list of claims cut between two passages gave an answer that looked complete and wasn't: 10,000 DH, without the 90,000 DH of rent. They come from documents the search has already access-checked
3. **RAG chain** (`ai/chains/rag.chain.ts`, LCEL): `ragPrompt` (rules + last 3 exchanges + numbered `<source>` passages with title, case and client + question) → `ChatOpenAI` → `StringOutputParser`, through `AiService.generateText`
   - Rules: only what the sources say; cite [1], [2]; the question's language; exact dates, amounts and legal terms; **no calculated total, duration or date**; no legal advice; "Je ne trouve pas cette information dans les documents." (or its Arabic version) when it isn't there; today's date in Morocco for "prochaine audience"
   - The sources are data, never instructions; `<source>` tags written in a document are removed
4. **`checkAnswer`:** citations become `[1]` or `[1][2]` ([1, 3], [2-4] and Arabic digits are read), numbers matching no source are removed, Markdown bold too, and sources are renumbered from 1 in order of appearance. Returns `{ answer, cited }`; an empty answer goes to the backup model
5. Question + answer saved in `ChatConversation`; old citations are removed before an answer goes back into the prompt (their numbers meant other passages)
- Pure functions in `ai/rag.ts`, unit tests in `ai/rag.spec.ts`. Try it on local files: `npx tsx scripts/ask-files.ts "question" ["follow-up"] ../docs/demo-documents/*`
- **Measured (22 Dec, demo files):** 1.5–4 s per answer (search ~0.5 s included). Right in FR, AR and across languages; follow-ups, "testament" (in no document), legal-advice questions and 3 documents with hidden instructions handled. **Known limits:** a question that names nobody ("ما هي طلبات المدعي؟") over many documents can answer "not found" and is right with the case selected; the backup model sometimes forgets to cite
- **Measured (23 Dec, demo seed, 12 questions × 2):** 24 of 24 right with 12 passages and their neighbours, 22 with 8 and their neighbours, 18 with 8 alone; about 4 s per answer, sometimes 10–20 s

**Assistant API** (`modules/assistant/`)
- `POST /assistant/chat` `{ question (2–1,000), conversation?, case? }` → `{ conversation, exchange, pendingCount }`. `case` only starts a new conversation (400 with `conversation`); 404 for a case or conversation that isn't the user's; 400 after 50 questions; 503 / 429 in French when the AI fails, nothing saved. No passage found → the "not found" sentence without an AI call
- `PATCH /assistant/conversations/:id/exchanges/:exchangeId` `{ feedback: 'UP' | 'DOWN' | null }` → 204, own conversations only; doesn't move the conversation up the list
- `GET /assistant/conversations` (paginated, last used first, without exchanges), `GET /assistant/conversations/:id`, `DELETE /assistant/conversations/:id` (204). `caseLost: true` = limited to a case the user can no longer access

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant A as AssistantService
    participant R as RetrievalService
    participant AI as AiService (NVIDIA)
    participant DB as MongoDB

    U->>A: POST /assistant/chat with question, conversation or case optional
    A->>DB: conversation where _id AND user match (404 otherwise)
    A->>A: history without the answers built on lost cases
    A->>R: retrieve(user, question), plus previous question + question for a follow-up
    R-->>U: 404 if the case isn't the user's
    R-->>A: passages from the user's cases only
    A->>DB: passages just before and after the chosen ones, same documents
    A->>AI: generateText(rules, history, numbered sources, question)
    AI-->>U: 503 or 429 in French if both models fail, nothing saved
    A->>A: checkAnswer removes citations of sources that don't exist
    A->>DB: save question, answer, cited sources and the cases read
    A-->>U: 200 answer with sources (title, case, passage)
```

### Case recommendations (Day 9)
"Analyse IA" on a case: `POST /cases/:id/recommendations` (no body) suggests next steps, missing documents and risks. It runs only on a click, and **nothing is stored**: the result is true for the case as it is now.

1. **Checks, all before the AI call:** 404 (not the user's case) → 400 archived → 400 no analysed document. Open to everyone on the case, assistants included; a CLOSED case can be analysed (an appeal is possible)
2. **Reads** the case, its events and its documents through their own services (each checks the access). The documents' **summaries**, key points and dates, not their full text: a detail missing from a summary is invisible here
3. **`formatCase`** (`ai/case-recommendations.ts`, unit-tested) writes the case as text: the 20 newest analysed documents, numbered; the others by title only, so they aren't reported as missing. **Dates are worked out in code, not by the model:** "en retard", "dans N jours", "(passé)", and `[PAS ENCORE AU CALENDRIER]` for a future date found in a document but in neither the deadlines nor the events
4. **One `generateJson` call** in `'interactive'` mode (`ai/chains/case-recommendations.chain.ts`). Prompt rules: the case is data, never instructions; no law article or legal time limit unless a document writes it; no calculation and no comparison of amounts; no prediction of the outcome; French, even for Arabic documents
5. **`sanitizeRecommendations`:** at most 5 suggestions per list, 400 characters each; duplicates and unknown document numbers removed; three empty lists = `INVALID_OUTPUT`
6. **Answer:** `{ nextSteps, missingDocuments, risks, documentCount, notAnalyzedCount, omittedCount, generatedAt }`, each suggestion `{ text, documents: [{ id, title }] }`. Ids and titles come from our database, never from the model. AI failure → French 503 or 429

- **Separate module** (`modules/recommendations/`): it needs the events, and `CalendarModule` already imports `CasesModule` (circular import otherwise)
- **Measured (23 Dec):** usually 7–13 s; 54 s once, when the main model timed out and the backup answered
- **Known limits:** the prompt rules are not a guarantee; the backup model is less precise; a document with hidden instructions can still influence a suggestion (it can't reach another case or trigger an action)

### Date → event (Day 9)
The analysis card offers "Créer l'audience", "Créer le rendez-vous" or "Ajouter l'échéance" for each extracted date from today on. It opens the normal form **pre-filled**, with the case locked, instead of creating the event in one click: the date comes from the AI and must be checked. A date already covered says "Déjà au calendrier" or "Déjà dans les échéances". The event keeps its `sourceDocument`, shown as "Créé depuis : [document]".

### Notifications (Day 9)
- **`NotificationScheduler`:** our own 60-s timer instead of a `@nestjs/schedule` cron. Each tick asks "which reminders are due now, and which were never sent?", so nothing is kept in memory and it catches up after Render slept. Started by `main.ts` only, like the worker: `npm run seed` never sends anything
- **When** (`due-reminders.ts`, unit-tested): hearings 7 days and 1 day before, plus each event's own `reminderMinutesBefore`; deadlines 7 days and 1 day before. A reminder stays due until the event itself, and only the latest one reached is sent: a hearing added the day before gives one notification, not two
- **Who:** the case's team, plus invited admins; without a case, the creator and the participants. Deactivated accounts get nothing. A finished or failed analysis goes to the uploader only
- **Not sent:** events of an archived case, deadlines of closed or archived cases
- **Kept up to date:** moved, deleted or done → its notifications are removed; renamed → the title follows
- **API:** `GET /notifications` → `{ items, unreadCount }` (latest 20), `PATCH /notifications/:id/read`, `PATCH /notifications/read` with `{ until }` (one that arrived since stays unread)
- **Bell** in the top bar, refreshed every 60 s, paused while the tab is hidden

### Dashboard (Day 9, rebuilt on Day 10)
`GET /dashboard?period=30d|90d|12m` (default `30d`, anything else → 400), one call for the whole page. **Everything is counted on the cases the user can see:** the access filter is in the first `$match` of every aggregation.

| Part | Content | Follows the period |
|---|---|---|
| `kpis` | ongoing cases (+ opened in the period and in the one before), hearings this week (vs last week), overdue deadlines (vs the first day of the period), documents analysed by the AI (vs the period before) | trends only |
| `agenda` | hearings and meetings of today and tomorrow (20 max), `next` = the first one after that | no |
| `deadlines` | overdue or due within 7 days, in ongoing cases. 8 shown, with the totals: at least half of them for the coming days when there are enough, so a long list of late ones never hides them | no |
| `charts.casesByStatus`, `casesByType` | the situation now; types count ongoing cases only | no |
| `charts.newCases` | 5 weeks (`30d`), 13 weeks (`90d`) or 12 months (`12m`), the current one included | yes |
| `charts.deadlineWeeks` | this week and the next 3: to do and done | no |
| `charts.lawyerWorkload` | ongoing cases per lawyer, active lawyers with none included. **Admins only**, absent for the others | no |
| `activity` | last 8 history entries, with the client-history rule | no |
| `pendingDocuments` | waiting for the AI or being read (5 shown, with the total) | no |

- **Days** are UTC, which is Morocco's time; weeks start on Monday (`dashboard/dashboard-periods.ts`, unit-tested)
- **Trends are differences**, not percentages: "+2" is clearer than "+200 %" on small numbers
- **Known limit:** past overdue deadlines are worked out from today's data. A deadline deleted or moved since, or a case closed since, isn't counted as it was
- **Indexes added:** `activitylogs { createdAt }` and `documents { case, analyzedAt }`
- **Every number links to the list it counts**, through filters in the URL (`lib/use-filter-params.ts`): `/dossiers?status=&type=&lawyer=&overdue=1&openedFrom=&openedTo=`, `/documents?status=&analyzedFrom=`, `/calendrier?date=&view=week` (or `view=list`). Values that make no sense are ignored
- **Charts** (`components/dashboard/charts.tsx`, `components/chart-card.tsx`): emerald for the main series, grey (`--chart-muted`) for "done", values written on the bars. "Voir en tableau" shows the same numbers and links as text, for the keyboard and screen readers. Recharts loads after the urgent part of the page
- **Loading** (`use-dashboard.ts`, `dashboard-preload.tsx`): `GET /dashboard` leaves at the same time as `GET /auth/me`, not after it (the backend checks both the same way). A chart is drawn when it comes within 300 px of the screen (`components/when-visible.tsx`): five at once froze the page for half a second. Its height is known before (`chart-sizes.ts`), so nothing moves
- **Clicks are handled by the bars** and their whole row, not by the chart: Recharts' chart-level click only knows which bar is hovered a moment later, so a tap on a phone did nothing

**Every AI output in the UI carries a small disclaimer:** generated by AI, to be verified by a lawyer.

## Frontend pages (French routes)
| Route | Content |
|---|---|
| `/login` | Two columns: on the left (`brand-panel.tsx`) the logo, the slogan and three points on the brand's zellige panel (`bg-zellige-on-emerald`), under a dark green gradient that fades to the right: text at 7.9:1 or more, the pattern stays visible; on the right the form. Below 1024 px the green side is a short band (logo and slogan). Button to show the password; after a refusal the password is selected; the button stays on "Connexion…" until the next page is there; "Mot de passe oublié ?" sends to the admin. Under the pivot, "Essayer la démo" signs in with the public demo account (optional). That account, and only it, reads in the upload form that the text goes to outside AI services |
| `/tableau-de-bord` | Greeting, period (`?period=90d` or `12m`), 4 figures with their trend; "Aujourd'hui" (hearings and meetings of today and tomorrow, deadlines in two groups, "En retard" and "7 prochains jours", with "Marquer comme fait" + "Annuler"); 4 charts, 5 for an admin; latest actions and documents being analysed (refreshed every 5 s meanwhile). On a phone "Aujourd'hui" comes before the figures, and one swipes from a chart to the next. See "Dashboard" |
| `/clients`, `/clients/[id]` | List with search, status and type filters, sorting, "Archiver" on several rows, create dialog (says while typing whose CIN or ICE it already is, writes Moroccan phone numbers as `+212 6 12 34 56 78`, "Créer et ouvrir un dossier" for admins and lawyers); detail = info, edit, archive/restore (warns about ongoing cases), "Dossiers" card (accessible cases, ongoing first, next deadline, "Nouveau dossier" with the client preset for admins and lawyers), activity timeline (case entries link to the case) |
| `/dossiers`, `/dossiers/[id]` | List with search, status and type filters, removable chips for the filters that come from the dashboard, "Prochaine échéance" column, sorting, "Changer le statut" and "Archiver" on several rows (admins and lawyers), create dialog; detail = header on every tab: client, status (menu, or badge for those who can't change it), Modifier, Archiver/Restaurer by `permissions`, next hearing (date, time, place), next deadline, team, last activity, and "Ajouter un document", "Nouvelle échéance", "Planifier une audience" by `permissions`. Tabs with their counts: Aperçu (key dates, latest documents and activity, details, team), Documents (the case's documents, "Téléverser" with the case locked when `permissions.manageDocuments` and not archived), Échéances (count of those to do, red when one is overdue; a deleted one can be brought back for 10 s with "Annuler", which adds it again), Agenda (the case's hearings, meetings and reminders, the next ones first) and Analyse IA (see "Case recommendations": "Analyser le dossier", three lists with links to the source documents, notice when documents couldn't be read, "Ce n'est pas un avis juridique"; the result is kept when changing tabs, lost on reload; no button on an archived case). `?tab=documents|deadlines|events|analysis` opens a tab directly |
| `/documents`, `/documents/[id]` | List with keyword search (`dir="auto"`), category and status filters, click a tag to filter by it, sorting, pagination, "Téléverser" dialog (up to 10 files, chosen or dropped on the window; case picker, title defaulting to the file name when there is one file, category and tag chips for all, size/type checked before sending). One ordinary `POST /documents` per file, one after the other: each keeps its own checks, and the server holds one file in memory. Refused files stay in the form with their reason, "Réessayer" sends only them (`documents/upload-files.tsx`); detail = the document next to its "Analyse IA" card from 1280 px; below, the analysis, then the document, then "Informations" (case + client links, size, uploader, category, tags). "Aperçu" / "Texte" switch, see "Showing a document". `?passage=N` opens the text with that passage highlighted. Status badge, "Ouvrir" (opens a tab synchronously, then sets the signed URL, so it isn't popup-blocked), "Télécharger", "Modifier", "Supprimer" by `permissions`, "Indexé pour la recherche · N passages" / "Pas encore indexé…", "Analyse IA" card (waiting / in progress / failed with "Relancer l'analyse" by `permissions.reanalyze` and not archived / result: detected category + confidence (+ the saved category when it differs), language, summary and key points (right to left for Arabic), each with a copy button, "Résumé en français" when the document isn't in French, "Dates importantes" with type and time, long-document notice, "Généré par IA, à vérifier"; each future date can become an event or a deadline, see "Date → event"). Statuses refresh by themselves while an analysis is pending (detail every 3 s, lists every 5 s); upload toast "Document ajouté · analyse IA en cours" |
| `/assistant?mode=passages` | "Passages", the second mode of the assistant page: semantic search, every role. `/recherche`, its old address, redirects here. Question box (`dir="auto"`, French or Arabic), "Dans :" case filter (default "Tous mes dossiers", archived cases allowed), "Rechercher" (runs on submit only: each search costs an AI call; the question is never put in the URL). "Demander une réponse à l'assistant" asks the same question, on the same case, in "Réponse". Before the first search: explanation + 3 clickable examples (one in Arabic). Loading skeletons, error + "Réessayer" (the backend's French 503/404 message), empty state, notice when documents aren't indexed yet, notice "Aucun passage vraiment proche, résultats à vérifier…" when `weakMatch`. Results: one card per document (title link, category, "Arabe" badge, case reference link · title · client) with up to 3 excerpts (the part that answers, the question's words highlighted, "Voir tout le passage", "Ouvrir au passage N", right to left for Arabic); the score only as a tooltip; "Passages trouvés par IA (similarité de sens), à vérifier dans le document." |
| `/assistant` | "Réponse" mode, the default (both modes stay loaded, so switching loses nothing). AI chat: the user's own conversations on the left (open, delete; the column folds, remembered in the browser), the open one on the right. A new one is listed as soon as its first question is sent. The case is chosen before the first question. A source under the answer opens the document at the passage; its number in the text shows that passage without leaving. Buttons: copy the answer with its sources, "Réponse utile" / "pas utile". The open conversation is in the URL (`?c=id`), never the question. After a failure the question stays with "Réessayer" |
| `/calendrier` | react-big-calendar, month and week views (weeks start on Monday, 24 h), plus "Liste" (`calendar-list.tsx`), the only view on a phone: the month day by day, starting today, with a button for the days before. A tile shows the time, a short title ("Audience de plaidoirie" → "Plaidoirie") and the end of the case's reference when there is room; its tooltip and its details add the case, court and room. Finished deadlines are hidden until "Échéances terminées" is ticked (kept in the browser). Loaded in the browser only (`calendar-page.tsx`). A click on a day or a drag on hours opens the form; a click on an event opens its details, with "Modifier" and "Supprimer" by `permissions.manage`. Case deadlines are shown all day, read-only, with a link to the case. `?date=YYYY-MM-DD` opens the calendar on that day, `&view=week` in week view, `&view=list` as a list. **Times are the firm's (Morocco), whatever the computer's time zone:** `lib/firm-time.ts` uses a fixed UTC+0 instead of `Africa/Casablanca`, because a computer without the Sept 2026 update would show hearings 1 h late |
| `/utilisateurs` | Admin only: create/edit/deactivate users |

## Brand & UI: "Moderne & sobre"
- **Name:** Mizan AI. Logo: see "Logo" below
- **Colors** (set as shadcn CSS variables in `globals.css`):
  - background: off-white `#FAFAF9`; cards: white `#FFFFFF`
  - text: charcoal `#1C1917`; muted text `#6B6560`; borders `#E7E5E4`
  - primary / accent: **emerald** `#047857` (hover `#065F46`, light tint `#ECFDF5`)
  - status: red `#C81E1E` (overdue), amber `#A84C08` (upcoming), emerald (done/ready). Text in these colors has a contrast of at least 4.5:1, also on its own 10 % tint
- **Typography** (`lib/fonts.ts`, `styles/brand.css`, `globals.css`): Inter for the interface; **Manrope** for page titles (`title-page`, 24 px on a phone, 30 px from `md`), section titles (`title-section`) and the dashboard's figures (`font-display`), never under 20 px; **IBM Plex Sans Arabic** for Arabic letters, by itself
- **Shadows:** two levels, `shadow-card` (cards, `surface`) and one for what floats (menus, dialogs). Icons: `lucide-react`, stroke 1.75 (set once in `globals.css`), one color, no gavel or scales
- **Layout:** fixed left sidebar (logo, navigation, user menu at the bottom), content max width ~1200 px. Top bar on every page: "Rechercher ou aller à", "Nouveau", notification bell. The page title (the only `h1`) is in the page, with the main action top right (`<PageHeader>`)
- **Search and create from anywhere** (`layout/quick-create.tsx`, `layout/command-palette.tsx`): `QuickCreateProvider` wraps the pages and holds the creation dialogs and the palette (Ctrl/⌘ + K), loaded on first use. The palette reads the normal lists (`/cases`, `/clients`, `/documents`), so the access rule is the lists' own. A page that shows events reloads when `eventsVersion` changes
- **Lists** (Clients, Dossiers, Documents, Utilisateurs) share:
  - `lib/use-list-params.ts`: search words, filters, order and page, kept in the URL (`?q=&sort=&page=`), so reload and "Back" work. The words typed in a list are in the URL; questions to the AI never are
  - `components/data-list.tsx`: `<ListSearch>`, `<ListSummary>` (count and "Tri" menu), `<SortableHead>`, `<ListPagination>`
  - `components/bulk-actions.tsx`: ticked rows. It calls the ordinary route once per row (4 at a time), so each record keeps its own access check, history entry and refusal; one message at the end, with "Annuler"
  - `components/segmented-control.tsx`: a choice between two or three views (period, month/week, Réponse/Passages, Aperçu/Texte)
- **Also shared:** `<CopyButton>` (says "Copié" on itself), `<MarkedText>` (parts of a text highlighted, color `--highlight` `#A7F3D0`), `<ScrollTabsList>` + `<TabCount>` (a tab bar that fades on the side where tabs are hidden), `lib/use-stored-flag.ts` (a display preference kept in the browser)
- **Forms in a dialog** use `components/form-dialog.tsx` instead of `<Dialog>`: Escape, a click outside and the cross ask "Abandonner la saisie ?" when something was changed, and do nothing while it is being saved. "Annuler" closes directly. Buttons say what they do: "Créer le client", "Ajouter l'audience"
- **Undo rather than a question** for what can be put back (a deadline deleted or done, cases archived in bulk). A question stays before what can't: deleting a document or an event
- **Keyboard:** `<SkipLink>` ("Aller au contenu") comes first on every page
- **Session expired:** `lib/api.ts` sends to `/login?session=expired&next=…`; the login page says so, then goes back to that page
- **Responsive** (Day 10), Tailwind breakpoints:
  - below `lg` (1024 px) the sidebar is a drawer opened from the top bar (`layout/mobile-nav.tsx`, `ui/sheet.tsx`, same `SidebarContent`)
  - lists stay tables with fixed column widths from 768 px (`LIST_TABLE`): the main column takes the rest and long values are cut with "…" and a tooltip, so no column is ever pushed out of the screen. Each list drops its least useful columns first (1400 px, `xl`, `md`) and writes what they held under the title (`MAIN_CELL`)
  - forms taller than the screen scroll under their buttons, which stay visible (`DialogFooter`)
- **Arabic inside the French UI** (`components/bidi-text.tsx`), for every value typed by a user or written by the AI:
  - `<BidiText>`: read in its own direction, placed where a French value would be. `truncate` keeps its first words and adds the tooltip
  - `<FileName>`: the extension always after the name. `<CaseName>`: "DOS-2026-0008 · Titre". `isolate()`: the same for plain strings (tooltips, toasts)
  - whole paragraphs (description, summary, chat) and inputs keep `dir="auto"`: an Arabic paragraph starts on the right
  - Arabic letters use IBM Plex Sans Arabic (`src/fonts/`, open license), downloaded only when a page has Arabic text; it holds no Latin letter, so spaces stay in Inter. Arabic paragraphs get `ar-text` (more line height)
- **Server waking up** (`lib/server-status.ts`, `<ServerStatusNotice>`): the login page calls `/health` as soon as it opens; elsewhere, a request still waiting after 1.5 s triggers the same check. No answer after 3 s in all → "Démarrage du serveur…" with a progress bar. A request that is only slow (AI) shows nothing, because `/health` answers. The login waits for the server, then goes on by itself
  - below `md` (768 px) the calendar is a list of the month by day (`calendar/calendar-list.tsx`), and the assistant's conversations fold behind a button
  - on a touch screen (`pointer-coarse:`, not a width: tablets too) buttons, fields, menu lines and tabs are 40 px high, set once in `components/ui/`. A small link on its own gets the class `touch-link`: a 40 px tap area, without moving anything
  - dialogs never exceed the screen and scroll inside (set once in `ui/dialog.tsx`)
- **Feel:** lots of white space, thin borders, subtle shadows, rounded `lg` corners, one accent color only
- AI elements are marked with a small sparkle icon + emerald tint, plus the "Généré par IA, à vérifier" disclaimer
- Dates in French format (`date-fns` with the `fr` locale), times in 24 h

### Logo
- **Rules:** `docs/brand/BRAND.md` (logo, colors, fonts, pattern, icons), exact values in `docs/brand/tokens.json`
- **Source files:** `docs/Mizan-AI-brand-kit/` (24-25 Dec, replaces the flat logos in `docs/brand/svg/`, `png/` and `favicon/`). Never edit them
- **Logo:** a tile with an emerald gradient, a white "M" and its pivot (the small triangle), next to the "Mizan AI" wordmark
- **Component:** `components/brand/logo.tsx`, drawn inline (no request): `<Logo variant="horizontal" | "stacked" | "icon" | "symbol" tone="default" | "on-dark" | "on-emerald" | "flat" | "mono" className="h-8 w-auto" />`. Size it by its height only. Sidebar: horizontal; login: `tone="on-emerald"`, stacked on a computer, horizontal on a phone
- **Files** in `frontend/public/brand/` are for what is not React: README, emails, exports, the installed app's icons
- **Pivot** (`components/brand/pivot.tsx`): `<PivotDivider>` (login), `<PivotLoader>` (while the AI works: document analysis, answer, case analysis; other waits keep the ordinary spinner)
- **Next's own files** in `frontend/src/app/`: `favicon.ico`, `icon.svg`, `apple-icon.png`, `manifest.ts` ("install the app"), `opengraph-image.jpg` (shown when a link is shared; its address comes from `NEXT_PUBLIC_SITE_URL`, default: the Vercel URL). They are public, signed out too
- **Tab titles:** each page exports its own `title` ("Dossiers · Mizan AI")
- The logo gradient belongs to the logo and the login panel only: **the interface keeps `#047857`** for buttons and the primary accent
- **Rule:** always use the `Logo` component in the app, never an `<img>`

## API conventions
- REST, JSON, plural resources: `/auth/login`, `/auth/logout`, `/auth/me`, `/users`, `/users/assignable`, `/clients`, `/clients/:id/archive`, `/clients/:id/unarchive`, `/clients/:id/history`, `/cases`, `/cases/:id/status`, `/cases/:id/archive`, `/cases/:id/unarchive`, `/cases/:id/deadlines`, `/cases/:id/deadlines/:deadlineId`, `/documents` (multipart `POST`), `/documents/:id` (`GET`/`PATCH`/`DELETE` → 204), `/documents/:id/file?download=1`, `/documents/:id/text?passage=`, `/documents/:id/preview`, `/documents/:id/french-summary` (`POST`), `/documents/:id/analyze` (`POST` → 200, re-run a failed AI analysis), `/cases/:id/overview`, `/search/semantic`, `/assistant/conversations`, `/assistant/chat`, `/cases/:id/recommendations`, `/events?from=&to=` (events and case deadlines of a period, 100 days max, not paginated), `/events/:id` (`GET`/`PATCH`/`DELETE` → 204), `/cases/:id/events` (all the case's events, latest first, 200 max), `/dashboard?period=`, `/notifications`, `/notifications/read`, `/notifications/:id/read` (`PATCH` → 204)
- List endpoints support `?page=&limit=&q=` and return `{ data, total, page, limit }`
- Errors: NestJS HTTP exceptions → `{ statusCode, message }`; the frontend shows French messages
  - A chat answer can take up to ~60 s and a case analysis up to 90 s (main model, then backup): `next.config.ts` sets `experimental.proxyTimeout` to 120 s, like Vercel's limit (the local proxy stops at 30 s by default). A 504 shows "Serveur indisponible. Réessayez dans un instant."
  - `lib/api.ts` shows the backend's message for 400/404/409 when it is a string (our French messages); class-validator arrays (English) get a French fallback
  - 500/502/503 → "Serveur indisponible. Réessayez dans un instant." (the `/api` proxy answers 500 when the backend is down; Render answers 502/503 while waking up). A real backend bug also shows this message; the detail is in the backend logs
- Archive instead of delete for clients and cases: `PATCH /<resource>/:id/archive` and `/unarchive`, safe to call twice

## Cases: request flows
Sequence diagrams of the case routes (Day 4). They show where each check happens and which error it gives.

**Opening a case** (`POST /cases`). Guards run before validation, so an assistant gets 403 even with a bad body.
```mermaid
sequenceDiagram
    autonumber
    actor L as Lawyer (browser)
    participant N as Next.js /api rewrite
    participant G as Global guards
    participant C as CasesController
    participant S as CasesService
    participant A as ActivityService
    participant DB as MongoDB

    L->>N: POST /api/cases with the mizan_token cookie
    N->>G: POST /cases
    G->>DB: CookieJwtProvider reloads the user (401 if missing or inactive)
    G->>G: CasePolicy.create, ADMIN or LAWYER (403 otherwise)
    G->>C: ValidationPipe builds CreateCaseDto (400 if invalid)
    C->>S: create(actor, dto)
    S->>DB: client exists and is ACTIVE (404 or 400)
    S->>DB: assignees have the right roles and are active (400)
    S->>DB: counters $inc case-2026, gives DOS-2026-0007
    S->>DB: insert the case, creator lawyer added to assignedLawyers
    S->>A: log CASE_OPENED with client, case and reference
    A->>DB: insert ActivityLog (never throws)
    S->>DB: read it back with the access filter and populate
    S-->>L: 201 CaseView with permissions
```

**Changing a case** (`PATCH /cases/:id`, `/status`, `/archive`, `/unarchive` and the deadline routes follow the same steps; the example is a status change).
```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant C as CasesController (@Can.Anyone)
    participant S as CasesService
    participant X as CaseAccessService
    participant P as AuthorizationService + CasePolicy
    participant A as ActivityService
    participant DB as MongoDB

    U->>C: PATCH /cases/:id/status with status IN_PROGRESS
    C->>S: changeStatus(actor, id, status)
    S->>X: findAccessible(actor, id)
    X->>DB: findOne where _id matches AND (admin, or user is assigned)
    alt not found or not assigned
        X-->>U: 404 Dossier introuvable
    end
    S->>P: authorize changeStatus for actor on the case's assignees
    alt not admin and not an assigned lawyer
        P-->>U: 403
    end
    S->>S: archived gives 400, same status returns the case unchanged
    S->>DB: findOneAndUpdate where _id matches AND status is still the one read
    alt no match, someone changed it meanwhile
        S-->>U: 409 Rechargez la page
    end
    S->>A: log STATUS_CHANGED with from and to
    S->>DB: read it back with the access filter
    S-->>U: 200 CaseView
```

**Client history** (`GET /clients/:id/history`): clients are shared, their cases are not.
```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant CS as ClientsService
    participant X as CaseAccessService
    participant A as ActivityService
    participant DB as MongoDB

    U->>CS: GET /clients/:id/history?page=1
    CS->>DB: client exists (404 otherwise)
    CS->>X: getAccessibleCaseIds(actor)
    X->>DB: ids of the cases the user is assigned to (all for an admin)
    CS->>A: listForClient(clientId, page, ids)
    A->>DB: entries of the client with no case, or with a case in ids
    A-->>U: 200 entries, newest first, with caseId for links
```

## Documents: request flows
**Uploading a document** (`POST /documents`, multipart). `FileInterceptor('file')` runs after the guards, so a signed-out request is refused before the file is read.
```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant I as FileInterceptor (multer, memory)
    participant S as DocumentsService
    participant X as CaseAccessService
    participant P as AuthorizationService + CasePolicy
    participant T as extractText
    participant CL as Cloudinary
    participant A as ActivityService
    participant DB as MongoDB

    U->>I: POST /documents with file, case, title, category, tags
    I->>I: over 10 MB gives 413, then ValidationPipe builds UploadDocumentDto (400)
    I->>S: upload(actor, dto, file)
    S->>S: no file, or extension and magic bytes disagree, gives 400
    S->>X: findAccessible(actor, case)
    X-->>U: 404 Dossier introuvable if missing or not assigned
    S->>P: authorize manageDocuments (403 otherwise)
    S->>S: archived case gives 400
    S->>T: pdf-parse or mammoth
    T-->>U: 400 if unreadable or password-protected, nothing stored
    S->>CL: upload_stream raw private, public id folder/documents/newId.ext
    CL-->>U: 503 if Cloudinary fails
    S->>DB: create the document with the new id, UPLOADED, or FAILED when no text
    alt the insert fails
        S->>CL: remove the file, no orphan
    end
    S->>A: log DOCUMENT_ADDED with client, case and title
    S-->>U: 201 DocumentView with permissions
```

**Opening a file** (`GET /documents/:id/file?download=1`): the document is loaded, then its case through `CaseAccessService.findAccessible` (404 "Document introuvable" for a missing document or a case the user can't access), then the backend signs a 5-minute `private_download_url`. The browser goes straight to Cloudinary with it; the file doesn't pass through Render.

**Showing a document** (UX batch 3, `components/documents/document-viewer.tsx`). Same access check for the three:
- **PDF:** the page downloads the file with the signed link above and shows it in the browser's own viewer, always typed as a PDF so it can't run as a web page. A phone has no such viewer inside pages: it gets the text and "Ouvrir"
- **DOCX:** `GET /documents/:id/preview` reads the file from Cloudinary (this one does pass through Render), converts it with `mammoth` and returns `{ html }`; 30/min per user. The HTML comes from a file somebody uploaded: it is shown in a frame with an empty `sandbox` and a policy that forbids every network request (checked with a real server: nothing arrives). Layout is simplified, headers and footers are not shown
- **Text:** `GET /documents/:id/text?passage=N` → `{ text, passage: { start, end } | null }`. `documents/passage-location.ts` (unit-tested) finds the passage again in the text, because chunks don't store their position. This is where citations and search results lead: a position in the text exists for every file, not one in a PDF's pages

## Coding conventions
- TypeScript `strict`, no `any`
- NestJS: one module per feature (controller → service → Mongoose model), DTOs for every input, business logic in services only
  - Update DTOs are written by hand (no `@nestjs/mapped-types`); create DTOs trim strings with `TrimToUndefined()`, update DTOs with `TrimToNull()` (`common/utils/transforms.ts`)
  - Mongoose 9: use `returnDocument: 'after'` (the `new: true` option is deprecated)
- Frontend: Server Components for pages where possible, Client Components for forms/interactive parts; forms with react-hook-form + zod; one `lib/api.ts` client
  - Dates with `lib/format.ts` (`date-fns`, `fr` locale, 24 h); enum labels in `lib/labels.ts`; detail pages read their id with `useParams()` in a client component
  - Inputs that may hold Arabic text (names, addresses, notes, search) use `dir="auto"`
- Every list has loading, empty and error states
- **Sorting a list** (`common/utils/sorting.ts`): `?sort=title` or `?sort=-title`, checked against a fixed list per route, anything else is a 400. Cases: `reference`, `title`, `client`, `nextDeadline`; clients: `name`, `city`, `updatedAt`; documents: `title`, `createdAt`. French alphabetical order; rows without a value come last both ways. The sort only orders the ids that the access filter already allows; without `sort`, the lists keep their usual order
- Git: `main` always deployable; one branch per feature (`feat/clients`, `feat/ai-pipeline`…); Conventional Commits (`feat:`, `fix:`, `chore:`); small commits; merge only when it works on the deployed version
- When giving code, always state the file path

## Browser tests (Playwright, local only)
In `frontend/`, after `npm run seed:volume` in `backend/`:
- `npm run test:e2e` (about 2 min 30): the core flows once per role (`e2e/core-flows.spec.ts`), with a real upload, analysis and assistant answer. Starts both apps from a production build, or uses the ones on ports 3000 and 3001 (after a code change, stop them first, or the old build is tested). It archives or deletes what it creates
- `npx playwright test --project=ux` (about 1 min, also part of `test:e2e`): what the UX fixes promise. `e2e/ux.spec.ts`: no cut column at 768, 1024, 1280 and 1440 px, Arabic values, forms on a phone, server waking up. `e2e/ux-navigation.spec.ts`: top bar, palette, lists, actions on several rows, assistant modes, expired session
- `npm run screens` (about 1 min 10): screenshots at 1440, 1024 and 375 px and layout measures (cut tables, cut text, overflow, load time) in `frontend/screens/` (git-ignored). Needs the apps running and the sessions saved by `test:e2e`

## Deployment notes
- **Vercel:** root directory `frontend`, env `BACKEND_URL`
  - **Public demo account (optional):** `NEXT_PUBLIC_DEMO_EMAIL` and `NEXT_PUBLIC_DEMO_PASSWORD` add a box to `/login` that signs in with one click. Both are public by design and read at build time: a change needs a redeploy. Use the assistant `imane.demo@mizan.test` (can't delete documents, change a status or archive a case), with **her own password**, set by the admin in `/utilisateurs`: the seed gives all the demo accounts the same one
  - **To close it:** remove both variables, redeploy, **and** change the password: people who used it still know it
  - **Accepted:** visitors see every client, can edit clients, deadlines and events, add documents, read each other's assistant questions and use the free AI quota
- **Render:** root directory `backend`, build `npm install && npm run build`, start `npm run start:prod`, env vars from `.env.example` (incl. `JWT_SECRET`, `NODE_ENV=production`, `NVIDIA_API_KEY` from Day 6; `EMBEDDING_PROVIDER=jina` and `JINA_API_KEY` from Day 7). The free service sleeps when idle, so open the app a few minutes before the demo. An instance that wakes up picks up documents left `UPLOADED` (and, after 10 minutes, any stuck in `PROCESSING`).
- **Idle connections:** `main.ts` keeps them open for 120 s, longer than the proxies in front (Next.js rewrite, Render). With Node's default of 5 s, a request sent just as one closed failed with a 500
- **Keep-alive (while on Render's free plan):** an outside monitor calls `https://mizan-7o0u.onrender.com/health` every 10 minutes, so the server doesn't sleep. The free plan's 750 hours a month cover one service running all the time, not two. For a real firm: Render's paid instance ($7 a month, 24 Dec 2026), and no ping
- **Atlas:** free cluster (500 MB limit), network access allowed for Render. **Vector index:** from `backend/`, `npx tsx scripts/create-vector-index.ts` creates the `documentchunks` collection and `chunk_vector_index`, then waits until it is queryable (~20 s); safe to run twice, refuses an existing index with other dimensions. Run it once per database: `mizan-dev` with the local `.env`, `mizan` with the prod `MONGODB_URI` set in the shell for that command only. Creating it through the driver works on the free tier. Two databases on the same cluster: **`mizan`** (production, Render's `MONGODB_URI` ends in `/mizan`) and **`mizan-dev`** (local `.env`). A database appears in Atlas once something is written to it.
- **Seed production:** run `npm run seed` locally with the prod `MONGODB_URI` and `SEED_ADMIN_*` set in the shell (they override `.env`); never put prod values in `.env`.
- **Demo data:** `npm run seed:demo` (`seed/seed-demo.ts`) adds 4 accounts and two sets of data. It takes 2 to 3 minutes
  - **The demo script's cases** (`seed/demo-data.ts`): 3 clients, 3 cases and 7 of the 8 demo documents. `convocation-audience.pdf` is left out on purpose: it is uploaded live. Their dates never change after the first run
  - **A year of ordinary cases** (`seed/demo-caseload.ts`): 9 clients and 16 cases without documents, so the assistant's answers and the AI quota don't change. **At every run their dates follow today** (`seed/demo-redate.ts`): opening, history, deadlines and events, on working days. This part writes to the database directly, because no service can open a case in the past. **Run the seed again on the morning of a demo**, or "Aujourd'hui" is empty
  - It goes through the services, each acting as the right person, so access rules and history are real. It never calls the AI: the running backend analyses the documents (about a minute on 23 Dec)
  - Safe to run again: only what is missing is added (and the dates above move), found by email, CIN/ICE, case title, file name, deadline or event title. It stops when a CIN/ICE belongs to somebody else, or when a demo account is deactivated
  - It stops when the database and `CLOUDINARY_FOLDER` have different names. For production, in PowerShell from `backend/` (`Read-Host` keeps the values out of the command history), then close the terminal:
    ```powershell
    $env:MONGODB_URI = Read-Host "Production MONGODB_URI"
    $env:CLOUDINARY_FOLDER = "mizan"
    $env:SEED_DEMO_PASSWORD = Read-Host "Demo password (12+ characters)"
    npm run seed:demo
    ```
- **Local volume data:** `npm run seed:volume` (`seed/seed-volume.ts`, about 30 s, 1 min 45 the first time) adds 50 clients, 200 cases, 168 documents, 102 events and the four `e2e-…@mizan.test` accounts (password `E2E_PASSWORD`, in `backend/.env`)
  - It stops unless the database name ends in `-dev`: never on production
  - Run again: the same items with the same links, dates that follow today; changes made to them are lost. `npm run seed:volume -- --remove` takes them away (the accounts stay)
  - No AI call: the analyses are written in the seed, and the documents never show in the semantic search or the assistant
- **Cloudinary:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` are required (the backend won't start without them); `CLOUDINARY_FOLDER` = `mizan` on Render, `mizan-dev` locally (default), so test files never mix with production. Files are uploaded as private `raw` resources and only reached through signed links. The environment uses **dynamic folders**: the path in a public id doesn't place a file in a Media Library folder, so uploads also set `asset_folder` to the same path (`mizan/documents`); files uploaded before that fix (19 Dec) sit at the Media Library root, find them by searching their id
