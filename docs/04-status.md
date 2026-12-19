# 04 — Status

> Claude Code updates this file at the end of every session ("fin de session"), then commits and pushes. Lives in the repo at `docs/04-status.md`.

**Last updated:** 19 Dec 2026 (end of Day 5)
**Current day in plan:** Day 6 (AI pipeline 1) next. On schedule (Days 2–5 each finished in one day)
**Finish by:** 29 Dec 2026 at the latest (official deadline not announced yet)
**Deployed URLs:** frontend: https://mizan-sable-five.vercel.app · backend: https://mizan-7o0u.onrender.com (`/health`)

## Done
- Challenge brief, scope, architecture, `CLAUDE.md` (Day 0)
- **Day 1**
  - Repo on GitHub, docs committed
  - Frontend skeleton (`frontend/`): Next.js 16 + Tailwind 4 + shadcn/ui (Radix, Nova). Brand colors and Inter applied, `/api/*` rewrite to `BACKEND_URL`, `Logo` component, temporary home page with an "État du système" health card
  - Backend skeleton (`backend/`): NestJS 12 (ESM), zod env validation, Mongoose connection, helmet, CORS, global `ValidationPipe`, `GET /health` (pings MongoDB)
  - Accounts: MongoDB Atlas, Cloudinary, NVIDIA, Render, Vercel
  - Deployed end to end: Vercel → `/api` rewrite → Render → Atlas, both from `main` (auto-deploy on push)
  - AI spike (`backend/scripts/ai-spike.ts`): models chosen and recorded in `03-architecture.md`; `NvidiaEmbeddings` class written (`backend/src/modules/ai/nvidia-embeddings.ts`); LangChain installed
- **Day 2** (PR #1, merged and deployed)
  - Backend auth: `@nestjs/authentication` global guard + `CookieJwtProvider` (JWT in httpOnly `mizan_token` cookie, user reloaded from DB on every request), `@nestjs/authorization` deny-by-default with `@Can()` policies, scrypt `PasswordHasher`
  - `POST /auth/login` (5/min rate limit), `POST /auth/logout`, `GET /auth/me`; `/health` public; `JWT_SECRET` required
  - Users: schema, `GET/POST/PATCH /users` (admin only via `UserPolicy`), pagination + search, deactivate instead of delete, admin can't lock themselves out
  - Shared helpers: `PaginationQueryDto`, `ParseObjectIdPipe`, duplicate-key → 409
  - `npm run seed` creates the first admin (idempotent); prod admin seeded in the `mizan` database
  - Frontend: `lib/api.ts` client (French errors, 401 → `/login`), `proxy.ts` cookie redirect, login page, app shell (sidebar by role, user menu, top bar), placeholder `/tableau-de-bord`, `/utilisateurs` page (search, create/edit dialog, deactivate/reactivate, loading/empty/error states)
  - Verified with curl locally and on the deployed URLs (login, Secure cookie through the Vercel rewrite, 401/403, deactivation, rate limit)
- **Brand** (PRs #2, #3, separate session): final Mizan AI logo files in `docs/brand/`, `Logo` component switched to them, Manrope removed
- **Day 3** (PR #4 + fix PR #5, merged and deployed)
  - Activity module (`modules/activity/`): `ActivityLog` schema (with `client?` / `case?` links and typed `details`), `ActivityService.log()` (never throws) and `listForClient()`; exported for cases and documents
  - Clients module: schema (PERSON: first + last name + CIN; COMPANY: company name + ICE + optional representative), unique CIN/ICE, `ClientPolicy` (all roles), create/update DTOs (`null` clears a field), type rules in `ClientsService`, archived = read-only
  - Routes: `GET/POST /clients`, `GET/PATCH /clients/:id`, `PATCH /clients/:id/archive|unarchive`, `GET /clients/:id/history`; search by any word order, `status` and `type` filters; every change logged (changed fields listed)
  - Frontend: `/clients` (search, filters, pagination, create dialog → opens the new client) and `/clients/[id]` (info, edit, archive/restore with confirmation, empty "Dossiers" card, history timeline with "Voir plus"); "Clients" in the sidebar; `date-fns` + `lib/format.ts`; `dir="auto"` for Arabic text
  - `lib/api.ts`: 500/502/503 → "Serveur indisponible. Réessayez dans un instant."
  - Login rate limit fixed: keyed on the email (it never triggered in production before, see decisions)
  - Mongoose 9: `returnDocument: 'after'` instead of the deprecated `new: true` (users service too)
  - Verified: 30 curl checks locally, browser click-through by Anas (incl. error state), deployed: `/api/clients` 401 without cookie, `/clients` redirects to login, rate limit 429 on the 6th try
- **Day 4** (PR #6, merged)
  - `CaseAccessService` (`modules/access/`): `caseFilter`, `getAccessibleCaseIds`, `findAccessible` (404 "Dossier introuvable" for a case that doesn't exist **or** isn't the user's)
  - Cases module: schema with `previousStatus` and embedded deadlines, `DOS-YYYY-NNNN` references from a `counters` collection, `CasePolicy` (`create`, `edit`, `changeStatus`, `manageDeadlines`), checks always 404 → 403
  - Routes: `GET/POST /cases`, `GET/PATCH /cases/:id`, `PATCH /cases/:id/status|archive|unarchive`, `POST /cases/:id/deadlines`, `PATCH/DELETE /cases/:id/deadlines/:deadlineId`, `GET /users/assignable`; conditional writes (409 on a concurrent change); every change logged on the client's timeline
  - Client history hides entries about cases the reader can't access (filtered in the query)
  - Frontend: `/dossiers` (search, status filter, "Prochaine échéance" column, create dialog with client search and assignee checklists), `/dossiers/[id]` (status menu, edit, archive/restore by `permissions`, tabs Aperçu + Échéances with add/edit/complete/delete), client page "Dossiers" card + "Nouveau dossier" with the client preset, case-aware history with links, archive warning for clients with ongoing cases
  - Sequence diagrams of the case flows in `03-architecture.md` ("Cases: request flows")
  - Verified locally on `mizan-dev`: curl checks for every slice (access per role, validation, archive read-only, deadlines, history per role), a scripted browser click-through per slice as admin, two lawyers and an assistant, builds and lint in both apps
- **Day 5** (PR #7 + fix PR #8, merged and deployed)
  - Storage module (`modules/storage/`): `StorageService` uploads PDF/DOCX to Cloudinary as **private** raw files, removes them (best effort), signs 5-minute links; `CLOUDINARY_*` now required, `CLOUDINARY_FOLDER` (`mizan-dev` default, `mizan` on Render)
  - Text extraction at upload (`documents/text-extraction.ts`): `pdf-parse` v2 + `mammoth`; unreadable/password-protected → 400, scans → stored as `FAILED` with the OCR message
  - Documents module: `LegalDocument` schema (collection `documents`), `CasePolicy.manageDocuments` (anyone assigned) and `deleteDocuments` (admin or assigned lawyer), checks 404 → 403 → archived 400; magic-byte check, UTF-8 file names, normalized tags; `DOCUMENT_ADDED` / `DELETED` on the client timeline
  - Routes: `POST /documents` (multipart), `GET /documents` (filters `case`, `category`, `status`, `tag`, keyword `q` with accent/hamza folding via `looseWordPattern`), `GET/PATCH/DELETE /documents/:id`, `GET /documents/:id/file?download=1` (signed link)
  - Frontend: `/documents` (search, filters, tag click, upload dialog with case picker and tag chips), `/documents/[id]` (Ouvrir, Télécharger, Modifier, Supprimer by permissions, extracted text preview, "Analyse IA" placeholder), "Documents" tab on cases, "Documents" in the sidebar, history entries link to documents; `lib/api.ts` sends `FormData` and turns 413 into a French message
  - 8 fake demo documents in `docs/demo-documents/` (+ README with the fictional cases and dates), generated by `backend/scripts/generate-demo-documents.ts` (`npx tsx scripts/generate-demo-documents.ts`): 4 FR PDF, 2 FR DOCX, 2 AR DOCX; hearings on 21 and 28 Jan 2027
  - Verified locally on `mizan-dev` with real Cloudinary uploads: access per role (admin, two lawyers, assistant), validation (bad type, renamed zip, too big, scan, archived case), FR + AR search and filters, edit, private file (plain URL 401, signed inline/attachment 200, expired 401), delete (record + file gone, history per role), 11 MB body passes the Vercel rewrite; builds and lint in both apps. Local DNS works again
  - Deployed: Render has the `CLOUDINARY_*` keys (same product environment as local) and `CLOUDINARY_FOLDER=mizan`; `/api/documents` 401 without a cookie, `/documents` redirects to login; Anas uploaded a PDF in production and opened it with "Ouvrir"; the file is private under `mizan/documents/`
  - Fix PR #8: uploads set Cloudinary's `asset_folder` (the environment uses dynamic folders, so files showed at the Media Library root); the 5 files uploaded before were moved into `mizan/documents` and `mizan-dev/documents`; confirmed by Anas with a new production upload

## In progress
- Nothing: Day 5 merged (PRs #7, #8)

## Next (Day 6: AI pipeline 1)
- [ ] Anas: rest of the Day 5 click-through on the deployed app, if not done yet: AR DOCX upload, Télécharger, search (`bail`, `جلسة`), tag filter, edit, delete as lawyer (history shows "Document supprimé"), no "Supprimer" for the assistant, a file just under 10 MB through Vercel
- [ ] Anas: click through the deployed cases (Day 4: lawyer A vs lawyer B, assistant on deadlines) with real prod accounts, if not done yet
- [ ] Pipeline in `AiService` (LangChain): picks up `UPLOADED` documents (incl. those uploaded on Day 5), reads the stored `extractedText`, one `generateJson` call → language, category (only if empty), summary, key points, dates; `PROCESSING` → `READY`/`FAILED`
- [ ] Every pipeline write is conditional on the document still existing (it can be deleted mid-run)
- [ ] Decide on Arabic PDFs: they extract as reversed presentation forms (NFKC + line reversal only partly helps); add the heuristic or keep it as a known limitation (the demo's Arabic files are DOCX)
- [ ] Document page: fill the "Analyse IA" card, poll the status while `PROCESSING`, "Généré par IA, à vérifier"
- Later days: Day 7 `DELETE /documents/:id` must also delete the document's chunks (comment in `DocumentsService.remove`); Day 10 seed uploads `docs/demo-documents/` through `DocumentsService`

## Decisions log
| Date | Decision | Why |
|---|---|---|
| 15 Dec 2026 | NVIDIA API catalog for LLM + embeddings | $0 budget, OpenAI-compatible |
| 15 Dec 2026 | Atlas Vector Search instead of a separate vector DB | one database, free tier |
| 15 Dec 2026 | Next.js `/api` rewrite to backend | first-party httpOnly auth cookie |
| 15 Dec 2026 | LangChain.js for the AI layer (inside NestJS, no Python service) | named in the brief; text splitting, vector store, prompts and chains out of the box |
| 15 Dec 2026 | Custom `NvidiaEmbeddings` class | NVIDIA retrieval models need `input_type` (passage/query) |
| 15 Dec 2026 | Single firm (no multi-tenancy) | simpler MVP; multi-firm on the roadmap |
| 15 Dec 2026 | Lawyers and assistants only see assigned cases; assistants get AI on those cases | least privilege, and assistants handle document intake |
| 15 Dec 2026 | Every document belongs to a case | simpler access rules and RAG filtering |
| 15 Dec 2026 | One global AI assistant page (optional case filter) | one chat UI to build |
| 15 Dec 2026 | Name "Mizan AI", style "Moderne & sobre", French UI and presentation | Moroccan identity, clean and fast to build with shadcn |
| 15 Dec 2026 | Letter generation, Docker, CI/CD, tests moved to LATER | 2 weeks solo |
| 15 Dec 2026 | Claude Code only for planning and coding (no Claude Project) | one source of truth in `docs/`, nothing to sync, plans based on the real code |
| 16 Dec 2026 | Keep Nest 12 CLI defaults: ESM, oxlint, Vitest (`no-explicit-any` set to error) | current standard; ESM suits LangChain. Relative imports end in `.js` |
| 16 Dec 2026 | Removed `@nestjs/observe` and `@nestjs/mau` added by the CLI | external accounts and telemetry not needed; we host on Render |
| 16 Dec 2026 | Kept the official NestJS agent skills; trimmed `backend/AGENTS.md` to accurate facts | skills match Nest 12; the generated file described Observe and sample code |
| 16 Dec 2026 | Backend on port 3001 locally; env vars become required on the day their feature lands | no clash with Next on 3000; the app runs before every account exists |
| 17 Dec 2026 | Merged the skeleton into `main` before the Vercel deploy | Vercel's Root Directory picker reads `main`; backend was already proven on Render |
| 17 Dec 2026 | `LLM_MODEL=qwen/qwen4-35b-a3b` (backup: `nvidia/nemotron-3.5-lightning-30b-a3b`) | accurate FR/AR classification and dates; structured output ~4 s vs ~10 s |
| 17 Dec 2026 | `EMBEDDING_MODEL=nvidia/nemotron-3.5-embed-1b`, `EMBEDDING_DIMENSIONS=1024` | 4/4 cross-language retrievals; 1024 as good as 2048 at half the storage |
| 17 Dec 2026 | Structured output via `withStructuredOutput` (`functionCalling`) | works with the chosen model; JSON fallback not needed |
| 17 Dec 2026 | Auth with Nest's first-party `@nestjs/authentication` + `@nestjs/authorization` (v1.0), JWT signed by `@nestjs/jwt` and read from the cookie by our own `CookieJwtProvider`; scrypt `PasswordHasher` instead of bcrypt | global guard, `@Public()`, `@CurrentUser()` and deny-by-default policies out of the box; less code than Passport |
| 17 Dec 2026 | Roles checked with `@Can(Policy, 'ability')`, read from the DB on every request (not from the token) | a role change or deactivation applies at once |
| 17 Dec 2026 | No refresh tokens: 1-day JWT cookie, re-login after | MVP; refresh tokens stay in LATER |
| 17 Dec 2026 | Separate databases on the same cluster: `mizan` (Render) and `mizan-dev` (local `.env`) | local tests never touch production data |
| 17 Dec 2026 | Seed runs from the compiled build (`nest build && node dist/seed/seed.js`) | `tsx`/esbuild doesn't emit decorator metadata, which Nest DI needs |
| 17 Dec 2026 | Next 16 `proxy.ts` (renamed from `middleware.ts`) checks only that the cookie exists; the backend verifies it | proxy can't call the backend cheaply; real checks stay server-side |
| 17 Dec 2026 | Feature PRs merged with a merge commit (not squash) | keeps the small Conventional Commits in `main` |
| 18 Dec 2026 | Clients use `firstName` + `lastName` instead of `fullName`; a COMPANY has a required `companyName` and an optional representative (first + last name) | CIN cards and court documents split NOM / Prénom; sorting and formal letters use the family name; easier AI matching of parties. A firm may register a company before knowing its contact |
| 18 Dec 2026 | CIN only for persons, ICE + company name only for companies; changing the type removes the others; CIN/ICE unique when set | no contradictory data; duplicates caught with a clear 409 |
| 18 Dec 2026 | Archived clients are read-only until restored; `PATCH /clients/:id/archive` and `/unarchive` | archive, never delete; an archived record shouldn't change silently |
| 18 Dec 2026 | `ActivityLog` gets `client?` and `case?` links and a typed `details`; `ActivityService.log()` is awaited but never throws (no transaction) | one query gives a client's whole timeline (cases and documents later); hiding entries by `case` keeps access rules; a missing history line must not fail a save |
| 18 Dec 2026 | Update DTOs written by hand, `null` clears a field; cross-field type rules checked in the service | `@nestjs/mapped-types` not installed, and `PartialType` would copy rules that depend on `type` |
| 18 Dec 2026 | Login rate limit keyed on the **email** only (IP as fallback), via `@Throttle({ getTracker })` | behind the Vercel rewrite `req.ip` is a Vercel IP that **changes between requests**, so IP-based keys never reached the limit in production (the Day 2 IP key never worked there either). Vercel's forwarded-IP headers can be faked via the public Render URL. Accepted trade-off: someone can block an account's login for a minute |
| 18 Dec 2026 | 500/502/503 from `/api` → "Serveur indisponible. Réessayez dans un instant." | the proxy answers 500 when the backend is down, Render 502/503 while waking up; clearer than a generic error |
| 18 Dec 2026 | A case the user can't access answers **404**, the same as a missing case; rights (`CasePolicy`) are checked after, so 404 → 403 | nobody can find out which cases exist by trying IDs |
| 18 Dec 2026 | Reads and writes go through `@Can.Anyone()` routes + checks in the service (`AuthorizationService.authorize`), only `POST /cases` uses a route-level `@Can` | record rights depend on the case's assignees, known only after loading it |
| 18 Dec 2026 | Case references `DOS-YYYY-NNNN` from a `counters` collection (atomic `$inc` + upsert), restarting each year | readable for lawyers; no duplicate when two cases are created at once |
| 18 Dec 2026 | A lawyer who opens a case is assigned automatically and can't remove themselves; lawyers must be LAWYER/ADMIN accounts, assistants ASSISTANT accounts | nobody loses access to the case they just created; roles stay consistent with the policy |
| 18 Dec 2026 | Only newly added assignees must be active; deactivated people stay assigned until removed (shown "inactif") | deactivating a user must not break saving the cases they were on |
| 18 Dec 2026 | Archived case = read-only, deadlines included; `previousStatus` restored by `/unarchive`; CLOSED stays editable | archive, never delete; restoring brings the case back as it was |
| 18 Dec 2026 | Conditional writes (the filter repeats the status read) → 409 on a concurrent change | no lost update and no wrong "from" status in the history, without transactions |
| 18 Dec 2026 | Deadlines embedded in the case; `YYYY-MM-DD` in the API, stored at 12:00 UTC; overdue = day before today (by calendar day), soon = 7 days | always read with the case and covered by its access rule; the day never shifts between time zones; no timezone library. Accepted: the list's `overdueCount` (server UTC day) can lag ~1 h after midnight in Morocco |
| 18 Dec 2026 | Assistants manage deadlines; deadlines can be deleted (not archived) and aren't logged in the history | matches the scope (assistants edit deadlines); a mistyped deadline isn't worth keeping; history stays about the case itself |
| 18 Dec 2026 | Client history filtered in the query with `getAccessibleCaseIds` (all IDs for an admin, one code path) | entries about other people's cases never leave the server |
| 18 Dec 2026 | Archiving a client leaves its cases untouched and only blocks new ones; the dialog warns about ongoing cases (counted among those the user can access) | archiving a client shouldn't silently close legal work; the count follows the access rule |
| 18 Dec 2026 | Case list hides "Avocats" and "Mis à jour" below 2xl (1536 px) | 7 columns didn't fit a 1280–1440 px laptop; full responsive pass on Day 10 |
| 19 Dec 2026 | Upload limit stays **10 MB** | an 11 MB body passed the Vercel `/api` rewrite and reached Render; also Cloudinary's free-plan limit for raw files |
| 19 Dec 2026 | Files **private** on Cloudinary (`type: 'private'`); `GET /documents/:id/file` returns a signed link valid 5 min after the access check; no `storageUrl` stored | a public URL would bypass the case access rule; the file goes straight from Cloudinary to the browser, not through Render. Downloads are named `file.pdf` (Cloudinary's signed links can't set the name; accepted) |
| 19 Dec 2026 | Delete documents: admin + the case's assigned lawyers; assistants upload and edit only. Real delete (record, then file), logged as `DELETED` | a mistaken upload must be removable, but not by everyone; documents aren't clients or cases, so "archive, don't delete" doesn't apply |
| 19 Dec 2026 | Text extracted at upload (Day 5), not in the AI job | Day 6 only sends stored text to the LLM; an unreadable or password-protected file is refused at once (400, nothing stored); a scan is kept as `FAILED` because the firm still wants the file |
| 19 Dec 2026 | Keyword search = regex substring with accent/hamza folding (`looseWordPattern`), **no `$text` index** | `$text` matches whole words only: `جلسة` never finds `الجلسة`, `contrat` never finds `contrats`; a text index also rejects `language: 'ar'` unless `language_override` is changed. Fine at firm scale; Atlas Search if it grows |
| 19 Dec 2026 | Tags normalized (trimmed, lowercase, deduplicated, max 10 × 40) | the tag filter stays an exact, indexed match |
| 19 Dec 2026 | `CLOUDINARY_FOLDER`: `mizan-dev` locally, `mizan` on Render; Cloudinary env vars required from Day 5 | test files never mix with production; same split as the two databases |
| 19 Dec 2026 | No `?case=` URL filter on `/documents`; the case's Documents tab shows a case's documents | one place per view, less URL state |
| 19 Dec 2026 | Demo Arabic files are DOCX, not PDF | pdfkit can't shape Arabic, and Arabic PDFs extract badly (see blockers) |
| 19 Dec 2026 | One Cloudinary product environment for local and production, split by `CLOUDINARY_FOLDER`; uploads also set `asset_folder` to the public id's path | same split as the two databases on one cluster; the environment uses dynamic folders, where the public id's path doesn't create Media Library folders |

## Open questions / blockers
- Official submission date: not announced (working to 29 Dec 2026)
- Qwen 4 used one odd Arabic word in a chat answer: check Arabic RAG answers on Day 8, switch to the backup LLM if weak
- Day 1 took two calendar days; Days 2, 3, 4 and 5 were each finished the same day: on schedule
- ~~Render env before merging Day 5~~: `CLOUDINARY_*` + `CLOUDINARY_FOLDER=mizan` set on Render (19 Dec)
- **Arabic PDFs** made by a browser or Word extract as reversed presentation forms; Arabic DOCX is fine. Decision on Day 6 (heuristic or known limitation)
- Windows Git Bash mangles Arabic arguments passed to `curl.exe`: test Arabic requests with Node `fetch` scripts instead
- ~~Local DNS~~: works again (19 Dec)
- The case list still scrolls sideways below ~1100 px: responsive pass on Day 10
- Next 16 dev shows a console error "Could not validate … instant navigation" on every page (dev only, there before Day 4): look at it if it ever shows in production
- ~~Login rate limit behind Vercel~~: fixed on Day 3 (keyed on the email, 429 confirmed in production)
- ~~Deployed app only checked with curl~~: browser click-through of the deployed app done by Anas (18 Dec)
