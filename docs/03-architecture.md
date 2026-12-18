# 03 — Architecture & Conventions

## Stack (fixed)
| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router) + React + TypeScript, shadcn/ui + Tailwind CSS |
| Backend | NestJS + TypeScript (REST API) |
| Database | MongoDB Atlas free cluster + Mongoose (`@nestjs/mongoose`) |
| Vector store | MongoDB Atlas Vector Search (same cluster, `documentchunks` collection) |
| LLM + embeddings | NVIDIA API catalog (build.nvidia.com), OpenAI-compatible |
| AI framework | LangChain.js (`@langchain/core`, `@langchain/openai`, `@langchain/mongodb`, `@langchain/textsplitters`) |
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
   ├── AI module (LangChain.js) ──► NVIDIA API (chat completions + embeddings)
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
│           ├── documents/       # upload, storage, keyword search
│           ├── ai/              # ai.service, nvidia-embeddings.ts, prompts/, chains/, pipeline, rag
│           ├── calendar/
│           ├── dashboard/
│           ├── notifications/
│           ├── access/          # CaseAccessService: which cases a user can see
│           └── activity/        # activity log (client history timeline)
│       └── seed/seed.ts         # npm run seed (first admin; demo data on Day 10)
├── frontend/                    # Next.js
│   └── src/
│       ├── app/
│       │   ├── (auth)/login/
│       │   └── (dashboard)/     # tableau-de-bord, clients, dossiers, documents,
│       │                        # calendrier, assistant, recherche, utilisateurs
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
- Search `?q=`: every word must match one of first/last/company name, email, phone, CIN, ICE, city (so a name matches in either order); filters `?status=ACTIVE|ARCHIVED|ALL` (default `ACTIVE`) and `?type=`

**Case** (Dossier): `reference` (unique, e.g. `DOS-2026-0001`), `title`, `description?`, `client → Client`, `assignedLawyers → User[]`, `assignedAssistants → User[]`, `type: 'CIVIL'|'COMMERCIAL'|'PENAL'|'FAMILY'|'LABOR'|'ADMINISTRATIVE'|'OTHER'`, `status: 'OPEN'|'IN_PROGRESS'|'AWAITING_HEARING'|'CLOSED'|'ARCHIVED'`, `court?`, `opposingParty?`, `deadlines: [{ title, dueDate, done, doneAt? }]`, `createdBy → User`

**Document**: `title`, `originalName`, `mimeType`, `size`, `storageUrl`, `storageId`, `case → Case` (**required** in the MVP), `client → Client` (copied from the case), `uploadedBy → User`, `tags: string[]`, `processingStatus: 'UPLOADED'|'PROCESSING'|'READY'|'FAILED'`, `processingError?`, `extractedText` (not returned in list endpoints), `language: 'fr'|'ar'|'other'`, `category`, `categoryConfidence`, `summary`, `keyPoints: string[]`, `extractedDates: [{ date, label, suggestedEventType }]`
- Text index on `title`, `tags`, `extractedText` for keyword search

**DocumentChunk** (written by LangChain's `MongoDBAtlasVectorSearch`): `text`, `embedding: number[]`, plus metadata fields `documentId`, `caseId`, `clientId`, `chunkIndex`, `documentTitle`
- IDs are stored as **strings** in chunk metadata so vector-search pre-filters stay simple
- Atlas Vector Search index on `embedding` (dimensions = the embedding model's output size), with `caseId` and `documentId` as filter fields
- Field names must match the LangChain store config (`textKey: 'text'`, `embeddingKey: 'embedding'`)

**Event**: `title`, `type: 'HEARING'|'MEETING'|'REMINDER'|'DEADLINE'`, `start`, `end?`, `location?`, `case? → Case`, `client? → Client`, `participants → User[]`, `reminderMinutesBefore?`, `sourceDocument? → Document` (when created by automation), `createdBy → User`

**Notification**: `user → User`, `type`, `message`, `link?`, `read`, `createdAt`

**ActivityLog**: `entityType: 'CLIENT'|'CASE'|'DOCUMENT'|'EVENT'`, `entityId`, `action: 'CREATED'|'UPDATED'|'ARCHIVED'|'UNARCHIVED'|'STATUS_CHANGED'|'CASE_OPENED'|'DOCUMENT_ADDED'`, `user → User`, `client?` (the client whose timeline shows the entry), `case?`, `details?: { fields?, from?, to?, label? }` (typed sub-document; the frontend turns it into French text) — powers "client history"
- Written only by feature services through `ActivityService.log()` (`modules/activity/`, exported to other modules); no API to edit or delete entries. `log()` never throws: a failed write is logged and the user's change still succeeds (no transaction, accepted for the MVP)
- `UPDATED` entries list the changed field names in `details.fields`; nothing is logged when nothing changed. Archive/restore log only when the status really changes
- Read with `GET /clients/:id/history` → `ActivityService.listForClient()`: `{ client: id }`, newest first, paginated, user name populated
- Cases and documents (Days 4–5) write entries with the same `client` id plus `case`, so they appear on the client timeline; the history must hide entries whose `case` the reader can't access

**ChatConversation**: `user → User`, `title` (first question, shortened), `caseFilter? → Case`, `messages: [{ role, content, sources: [{ document, chunkIndex, title }] }]`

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
- **Case access (one place):** `CaseAccessService.getAccessibleCaseIds(user)` returns all case IDs for an admin, and for lawyers/assistants the cases where they are in `assignedLawyers` or `assignedAssistants`. Every service that returns cases, documents, deadlines, events, search or AI results uses it. Never trust a case ID sent by the client without checking it.
- Events visible to a user: events they created or participate in + events linked to their accessible cases
- **RAG respects permissions:** vector search always uses a `preFilter` on the case IDs the user can access
- Global `ValidationPipe` (`whitelist: true, forbidNonWhitelisted: true, transform: true`), DTOs with class-validator
- `helmet`, CORS limited to the frontend URL, `@nestjs/throttler` on login and AI endpoints
- Upload limits: PDF/DOCX only, max 10 MB
- Secrets only in env vars; `.env.example` in both apps

## AI design
**One module, one service, built on LangChain.js.** All model calls go through `AiService` (backend only). LangChain provides the building blocks; keep chains simple (no agents in the MVP).

| Need | LangChain piece |
|---|---|
| Chat model | `ChatOpenAI` (`@langchain/openai`) with `configuration: { baseURL: NVIDIA_BASE_URL, apiKey: NVIDIA_API_KEY }`, `model: LLM_MODEL` |
| Embeddings | Custom `NvidiaEmbeddings` class (see below) |
| Chunking | `RecursiveCharacterTextSplitter` (`@langchain/textsplitters`) |
| Vector store + retriever | `MongoDBAtlasVectorSearch` (`@langchain/mongodb`) on the `documentchunks` collection |
| Prompts | `ChatPromptTemplate` (`@langchain/core/prompts`), one file per task in `ai/prompts/` |
| Structured JSON | `model.withStructuredOutput(zodSchema)`; fallback: `JsonOutputParser` + zod validation + one retry, if the chosen model doesn't support tool calling / JSON mode |
| Chains | LCEL (`prompt.pipe(model).pipe(parser)`, `RunnableSequence`) in `ai/chains/` |

`AiService` exposes:
- `chat(messages, options)`: chat completion
- `generateJson<T>(prompt, zodSchema)`: structured output, validated with zod
- `getVectorStore()`: the configured `MongoDBAtlasVectorSearch` instance (used by the pipeline and RAG)

**`NvidiaEmbeddings`** (`ai/nvidia-embeddings.ts`, ~20 lines): extends `Embeddings` from `@langchain/core/embeddings`. NVIDIA retrieval models need `input_type`, which the standard `OpenAIEmbeddings` may not send, so:
- `embedDocuments(texts)` → calls NVIDIA `/embeddings` with `input_type: 'passage'` (indexing)
- `embedQuery(text)` → calls it with `input_type: 'query'` (searching)
- Sends texts in batches and handles 429 errors

**Docs:** LangChain.js changes quickly and many tutorials are outdated. Follow the current official LangChain.js docs for import paths.

**Config (env):** `NVIDIA_API_KEY`, `NVIDIA_BASE_URL=https://integrate.api.nvidia.com/v1`, `LLM_MODEL`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS`
- Free endpoints have usage limits: never re-process a document that is already `READY`, keep test runs small, and handle 429 errors with a clear message.

**Chosen models (Day 1 spike, 17 Dec 2026, `backend/scripts/ai-spike.ts`):**
| Env var | Value | Why |
|---|---|---|
| `LLM_MODEL` | `qwen/qwen4-35b-a3b` | Correct language, category and dates on FR + AR convocations; structured output ~4 s per document |
| `EMBEDDING_MODEL` | `nvidia/nemotron-3.5-embed-1b` | 4/4 correct retrievals on FR/AR samples, incl. cross-language (FR question → AR passage); < 1 s per batch |
| `EMBEDDING_DIMENSIONS` | `1024` | The model supports a `dimensions` parameter; 1024 scored the same as its default 2048 at half the storage (Atlas free tier = 500 MB) |

- **Structured output:** `withStructuredOutput(zodSchema, { method: 'functionCalling' })` works with the chosen LLM. The `JsonOutputParser` fallback also works but isn't needed.
- **Backup LLM:** `nvidia/nemotron-3.5-lightning-30b-a3b`. It was equally accurate, with faster French chat (~6 s vs ~11 s) and slightly cleaner Arabic chat, but structured output took ~10 s per document. Switch if Qwen's RAG answers in Arabic are weak.
- `NvidiaEmbeddings` sends `dimensions` to the API, so the vector index must use the same value. Changing it means re-embedding every document.
- Not available to this API key (404): `google/gemma-3-12b-it`, `nvidia/llama-3.2-nv-embedqa-1b-v1`, `nvidia/nv-embedqa-mistral-7b-v2`. `nvidia/nemotron-3.5-embed-8b` worked but was no better, ~9× slower, and has 4096 dims.

**Prompts** live in `modules/ai/prompts/*.ts` as `ChatPromptTemplate`s (one file per task), written in French, with the instruction to answer in the language of the question.

### Pipeline 1: on upload (classify + summarize)
1. Upload → Cloudinary → `Document` saved with `processingStatus: PROCESSING` → API responds immediately
2. In-process async job (no queue in MVP):
   - Extract text: `pdf-parse` (PDF), `mammoth` (DOCX). If no text (scanned PDF) → `FAILED` with message "OCR non supporté"
   - **One LLM call → JSON** via `generateJson` (zod schema): `{ language, category, categoryConfidence, summary, keyPoints[], extractedDates[{ date, label, suggestedEventType }] }` (long docs: send the first ~12k characters for the MVP)
   - Split with `RecursiveCharacterTextSplitter` (`chunkSize: 1000`, `chunkOverlap: 150`) into LangChain `Document`s with metadata `{ documentId, caseId, clientId, chunkIndex, documentTitle }`
   - `vectorStore.addDocuments(chunks)` → `NvidiaEmbeddings.embedDocuments` (passage mode) → chunks saved in `documentchunks`
   - `processingStatus: READY` (or `FAILED` + error), notify uploader
3. Frontend polls the document status every few seconds while `PROCESSING`

### Pipeline 2: semantic search & RAG chat
**One global assistant page** ("Assistant IA", route `/assistant`) with a conversation list on the side and an optional case filter dropdown ("Tous mes dossiers" or one case).

1. Retriever: `vectorStore.asRetriever({ k: 6, filter: { preFilter: { caseId: { $in: accessibleCaseIds } } } })` (narrowed to the selected case if the filter is used, after checking access); the question is embedded with `embedQuery` (query mode)
2. **Semantic search page:** `vectorStore.similaritySearchWithScore(query, 10, filter)` → results grouped by document, with the matching excerpt
3. **RAG chain** (LCEL, `ai/chains/rag.chain.ts`): retriever → format excerpts as numbered sources with document titles → `ChatPromptTemplate` (system rules + sources + recent chat history + question) → `ChatOpenAI` → `StringOutputParser`
   - Rules: answer in the question's language, cite sources as [1], [2], say "Je ne trouve pas cette information dans les documents" when the sources don't contain the answer
4. Return `{ answer, sources[] }`; the UI shows sources as links to the documents
5. Conversation saved in `ChatConversation` (history stored in MongoDB, last few messages passed into the prompt)

### SHOULD features
- **Case recommendations:** collect case status, deadlines, document summaries → recommendations chain (`ChatPromptTemplate` + `withStructuredOutput`) → `{ nextSteps[], missingDocuments[], risks[] }` shown with a "suggestion IA, à vérifier" label
- **Date → event automation:** `extractedDates` shown on the document page with a "Créer l'audience" button → creates an `Event` linked to the case and source document
- **Notifications:** sent to the case's assigned lawyers and assistants; `@nestjs/schedule` cron (hourly) creates notifications for events/deadlines due in 1 and 7 days; the frontend polls unread count

**Every AI output in the UI carries a small disclaimer:** generated by AI, to be verified by a lawyer.

## Frontend pages (French routes)
| Route | Content |
|---|---|
| `/login` | Login form with Mizan branding |
| `/tableau-de-bord` | Upcoming hearings & meetings, overdue/upcoming deadlines, recent documents + AI status; stats cards for admin only |
| `/clients`, `/clients/[id]` | List with search, status and type filters, create dialog; detail = info, edit, archive/restore, cases (Day 4), activity timeline |
| `/dossiers`, `/dossiers/[id]` | List with status filter; detail tabs: Aperçu, Échéances, Documents, Audiences, Analyse IA |
| `/documents`, `/documents/[id]` | List + keyword search; detail = preview link, AI summary, key points, category, extracted dates (+ "Créer l'audience") |
| `/recherche` | Semantic search with excerpts |
| `/assistant` | Global AI chat with sources and case filter |
| `/calendrier` | react-big-calendar month/week view, event dialog |
| `/utilisateurs` | Admin only: create/edit/deactivate users |

## Brand & UI: "Moderne & sobre"
- **Name:** Mizan AI. Logo: see "Logo" below
- **Colors** (set as shadcn CSS variables in `globals.css`):
  - background: off-white `#FAFAF9`; cards: white `#FFFFFF`
  - text: charcoal `#1C1917`; muted text `#78716C`; borders `#E7E5E4`
  - primary / accent: **emerald** `#047857` (hover `#065F46`, light tint `#ECFDF5`)
  - status: red `#DC2626` (overdue), amber `#D97706` (upcoming), emerald (done/ready)
- **Typography:** Inter (via `next/font`), semibold headings, no serif. The logo text is drawn in the SVGs, so it needs no font
- **Layout:** fixed left sidebar (logo, navigation, user menu at the bottom), top bar with page title + notification bell, content max width ~1200 px
- **Feel:** lots of white space, thin borders, subtle shadows, rounded `lg` corners, one accent color only
- AI elements are marked with a small sparkle icon + emerald tint, plus the "Généré par IA, à vérifier" disclaimer
- Dates in French format (`date-fns` with the `fr` locale), times in 24 h

### Logo
- **Source files:** `docs/brand/` (`svg/`, `png/`, `favicon/`). Never edit them.
- **Logo:** a `#064E3B` tile with a white "M" symbol and pivot, next to the "Mizan AI" wordmark
- **In the app** (`frontend/public/brand/`, SVG):

  | File | Background | Used by |
  |---|---|---|
  | `mizan-logo-primary` | light (off-white, white) | `<Logo />`: sidebar |
  | `mizan-logo-primary-on-dark` | charcoal / dark | `<Logo background="dark" />` |
  | `mizan-logo-primary-on-emerald` | emerald | `<Logo background="emerald" />` |
  | `mizan-logo-primary-stacked` | light | `<Logo variant="stacked" />`: login page |
  | `mizan-logo-primary-stacked-white` | dark or emerald | `<Logo variant="stacked" background="dark" />` |
  | `mizan-app-icon` | any (has its own tile) | `<Logo variant="icon" />`: collapsed sidebar / mobile header (Day 10) |

  `frontend/src/app/`: `favicon.ico`, `icon.svg`, `apple-icon.png` (from `docs/brand/favicon/apple-touch-icon.png`), picked up automatically by Next for the browser tab and home-screen icon
- **Component:** `frontend/src/components/brand/logo.tsx`: `<Logo variant="horizontal" | "stacked" | "icon" background="light" | "dark" | "emerald" height={32} />`. Defaults: horizontal, light, 32 px (stacked: 96 px). The width follows the SVG's aspect ratio; alt text "Mizan AI"
- **Logo colors:** tile and symbol `#064E3B`; pivot and "AI" `#059669`; wordmark `#1C1917`; on dark backgrounds `#34D399`
- The logo colors belong to the logo only: **the interface keeps `#047857`** for buttons and the primary accent
- **Rule:** always use the `Logo` component, never an `<img>` with the file path directly

## API conventions
- REST, JSON, plural resources: `/auth/login`, `/auth/logout`, `/auth/me`, `/users`, `/clients`, `/clients/:id/archive`, `/clients/:id/unarchive`, `/clients/:id/history`, `/cases`, `/cases/:id/deadlines`, `/documents`, `/documents/:id`, `/search/semantic`, `/assistant/conversations`, `/assistant/chat`, `/cases/:id/recommendations`, `/events`, `/dashboard`, `/notifications`
- List endpoints support `?page=&limit=&q=` and return `{ data, total, page, limit }`
- Errors: NestJS HTTP exceptions → `{ statusCode, message }`; the frontend shows French messages
  - `lib/api.ts` shows the backend's message for 400/404/409 when it is a string (our French messages); class-validator arrays (English) get a French fallback
  - 500/502/503 → "Serveur indisponible. Réessayez dans un instant." (the `/api` proxy answers 500 when the backend is down; Render answers 502/503 while waking up). A real backend bug also shows this message; the detail is in the backend logs
- Archive instead of delete for clients and cases: `PATCH /<resource>/:id/archive` and `/unarchive`, safe to call twice

## Coding conventions
- TypeScript `strict`, no `any`
- NestJS: one module per feature (controller → service → Mongoose model), DTOs for every input, business logic in services only
  - Update DTOs are written by hand (no `@nestjs/mapped-types`); create DTOs trim strings with `TrimToUndefined()`, update DTOs with `TrimToNull()` (`common/utils/transforms.ts`)
  - Mongoose 9: use `returnDocument: 'after'` (the `new: true` option is deprecated)
- Frontend: Server Components for pages where possible, Client Components for forms/interactive parts; forms with react-hook-form + zod; one `lib/api.ts` client
  - Dates with `lib/format.ts` (`date-fns`, `fr` locale, 24 h); enum labels in `lib/labels.ts`; detail pages read their id with `useParams()` in a client component
  - Inputs that may hold Arabic text (names, addresses, notes, search) use `dir="auto"`
- Every list has loading, empty and error states
- Git: `main` always deployable; one branch per feature (`feat/clients`, `feat/ai-pipeline`…); Conventional Commits (`feat:`, `fix:`, `chore:`); small commits; merge only when it works on the deployed version
- When giving code, always state the file path

## Deployment notes
- **Vercel:** root directory `frontend`, env `BACKEND_URL`
- **Render:** root directory `backend`, build `npm install && npm run build`, start `npm run start:prod`, env vars from `.env.example` (incl. `JWT_SECRET`, `NODE_ENV=production`). The free service sleeps when idle, so open the app a few minutes before the demo.
- **Atlas:** free cluster (500 MB limit), network access allowed for Render, create the vector index on `documentchunks`. Two databases on the same cluster: **`mizan`** (production, Render's `MONGODB_URI` ends in `/mizan`) and **`mizan-dev`** (local `.env`). A database appears in Atlas once something is written to it.
- **Seed production:** run `npm run seed` locally with the prod `MONGODB_URI` and `SEED_ADMIN_*` set in the shell (they override `.env`); never put prod values in `.env`.
- **Cloudinary:** upload with `resource_type: 'raw'`; check the account's security settings allow PDF delivery
