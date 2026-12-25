# 04 — Status

> Claude Code updates this file at the end of every session ("fin de session"), then commits and pushes. Lives in the repo at `docs/04-status.md`.

**Last updated:** 24 Dec 2026 (new login page live; Anas's rehearsal, video and submission left)
**Current day in plan:** Day 10, step 6 of 6. On schedule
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
  - Frontend: `/documents` (search, filters, tag click, upload dialog with case picker and tag chips), `/documents/[id]` (Ouvrir, Télécharger, Modifier, Supprimer by permissions, extracted text preview, "Analyse IA" placeholder, filled on Day 6), "Documents" tab on cases, "Documents" in the sidebar, history entries link to documents; `lib/api.ts` sends `FormData` and turns 413 into a French message
  - 8 fake demo documents in `docs/demo-documents/` (+ README with the fictional cases and dates), generated by `backend/scripts/generate-demo-documents.ts` (`npx tsx scripts/generate-demo-documents.ts`): 4 FR PDF, 2 FR DOCX, 2 AR DOCX; hearings on 21 and 28 Jan 2027
  - Verified locally on `mizan-dev` with real Cloudinary uploads: access per role (admin, two lawyers, assistant), validation (bad type, renamed zip, too big, scan, archived case), FR + AR search and filters, edit, private file (plain URL 401, signed inline/attachment 200, expired 401), delete (record + file gone, history per role), 11 MB body passes the Vercel rewrite; builds and lint in both apps. Local DNS works again
  - Deployed: Render has the `CLOUDINARY_*` keys (same product environment as local) and `CLOUDINARY_FOLDER=mizan`; `/api/documents` 401 without a cookie, `/documents` redirects to login; Anas uploaded a PDF in production and opened it with "Ouvrir"; the file is private under `mizan/documents/`
  - Fix PR #8: uploads set Cloudinary's `asset_folder` (the environment uses dynamic folders, so files showed at the Media Library root); the 5 files uploaded before were moved into `mizan/documents` and `mizan-dev/documents`; confirmed by Anas with a new production upload

- **Day 6** (PR #10, merged and deployed)
  - AI layer (`modules/ai/`):
    - `AiService.generateJson` (LCEL + `withStructuredOutput`), errors mapped to `AiError` reasons (`RATE_LIMIT`, `TIMEOUT`, `INVALID_OUTPUT`, `UNAVAILABLE`) without document text
    - `ChatOpenAI` timeout 150 s, 1 retry
    - `NVIDIA_API_KEY` required; `NVIDIA_BASE_URL` and `LLM_MODEL` have defaults
  - Analysis chain:
    - French prompt that marks the document as data
    - summary and key points in the document's language, exact legal terms
    - only dates written in full
    - loose zod schema for the model, then `sanitizeAnalysis` (codes, ranges, calendar dates, times, duplicates)
    - `prepareDocumentText` (strips `<document>` tags; long texts → first 9,000 + last 3,000 chars)
    - 11 Vitest unit tests (`npm test`); `backend/AGENTS.md` updated (unit tests for costly pure functions only)
    - `scripts/analyze-file.ts` runs the chain on local files
  - `DocumentAnalysisWorker`:
    - the document status is the queue; started by `main.ts` only (never by the seed)
    - atomic claim with a run id; writes conditional on it
    - category filled only when empty; `aiCategory` always kept
    - 60-s sweep (stuck > 10 min → requeued, FAILED after 3 attempts); shutdown gives the current document back
  - Documents:
    - analysis fields on `LegalDocument`
    - `GET /documents/:id` returns `analysis` + `permissions.reanalyze`
    - upload kicks the worker
    - `POST /documents/:id/analyze` (FAILED with text only, 404 → 403 → 400 archived, 10/min per user keyed on the user id)
  - Frontend:
    - "Analyse IA" card: waiting / in progress / failed + "Relancer l'analyse" / result with category + confidence, language, summary, key points, dates with type and time, long-document notice, "Généré par IA, à vérifier"; Arabic right to left
    - detail page polls every 3 s, lists and the case's Documents tab every 5 s (quiet, paused when hidden, stop after 3 min)
    - upload toast "Document ajouté · analyse IA en cours"
  - Docs: `03-architecture.md` (fields, prompt, worker design + sequence diagram, `/analyze`, confidentiality, latency), `02-scope.md` LATER (self-hosted model, OCR for Arabic PDFs)
  - Verified locally on `mizan-dev`:
    - prompt on the 8 demo files: all categories right (0.93–0.97), hearings 21 Jan 09:30 and 28 Jan 10:00
    - worker: the 4 Day 5 documents went READY; hard kill mid-run → swept and redone; the seed doesn't start the worker
    - API, 27 checks:
      - empty category filled; READY → 400
      - other lawyer 404; delete mid-run → result dropped
      - 11th call 429, another user not blocked
      - wrong key → FAILED with French message and `UNAVAILABLE (401)` in the log; archived case → 400; re-analysis → READY; double click → 400
    - full run: 8 uploads → all READY in 10.4 min (~75 s each), user-chosen category kept, both hearings found, Arabic detected
    - builds, lint and tests in both apps
  - Deployed (20 Dec, 17:05): `NVIDIA_API_KEY` on Render; PR #10 merged with a merge commit; `/health` OK; `POST /documents/:id/analyze` answers 401 without a cookie on Render and through the Vercel rewrite (404 before the deploy), so the new code started with a valid env
  - **Not verified yet:** the UI in a browser (no automation tool here), and the SIGTERM shutdown hook (only testable on Render)

- **Day 7** (PR #12, merged and deployed)
  - Built (21 Dec): vector index script (`mizan-dev` done), chunking + `DocumentChunk` + `AiService.embedPassages/embedQuery`, indexing queue in the worker (automatic backfill), chunks deleted with the document, `POST /search/semantic`, `/recherche` page, "Indexé pour la recherche" on the document page
  - Added (22 Dec): embeddings switched to **Jina** (`EMBEDDING_PROVIDER`, `RetrievalEmbeddings`), `indexModel` on documents (automatic re-indexing after a switch), results more than 0.10 below the best one left out, warning when the best score is under 0.60, leftover chunks removed at startup, `indexAttempts` reset after a success
  - Verified locally on `mizan-dev`, 21 Dec: index created through the driver in ~20 s and safe to run twice; embedding outage path; search API (401, 400 × 5, 404 × 2, 200 empty, French 503, 429 after 20/min); login redirect on `/recherche`
  - Verified locally on `mizan-dev`, 22 Dec, with real embeddings: 14 documents indexed in 16 s (29 chunks, 0 orphans); FR question → FR + AR convocations; one search per active lawyer and assistant (8), nothing outside their cases; document of another model hidden, then re-indexed; same document indexed twice → no duplicates; backend killed during indexing → recovered (10-min wait simulated); deleted during indexing → chunks removed; leftover chunks removed at startup; 7 env combinations; 27 unit tests, builds and lint in both apps
  - Browser check of `/recherche`, the document page and the upload dialog done by Anas (22 Dec)
  - Deployed (22 Dec): vector index created on `mizan`, `EMBEDDING_PROVIDER=jina` and `JINA_API_KEY` on Render; `POST /search/semantic` 401 without a cookie on Render and through the Vercel rewrite, `/recherche` redirects to login; Render indexing logs and a real production search confirmed by Anas

- **Day 8** (PRs #13, #14, #15, merged and deployed 22 Dec; production checked by Anas after each)
  - LLM (PR #13, `fix/llm-model`): Nemotron Super with an automatic backup model, reasoning off, stricter date rules in the analysis prompt. 8/8 demo files right with each model (`scripts/analyze-file.ts`)
  - AI assistant (PR #14, `feat/rag-chat`):
    - `RetrievalService`: one access-checked vector search for `/recherche` and the assistant (same results as before on 50 searches)
    - RAG chain with checked citations, numbered from 1 (`scripts/ask-files.ts` to try it)
    - `/assistant` API: private conversations, 10 questions/min per user, answers hidden after losing access to a case
    - `/assistant` page: conversation list, case filter, sources that open the passage, retry after an error
    - Verified on `mizan-dev`: 37 end-to-end API checks, 26 browser checks
  - Calendar (PR #15, `feat/calendar`):
    - `modules/calendar/`: `GET /events?from=&to=` (events + case deadlines), `POST /events`, `GET/PATCH/DELETE /events/:id`; `CasePolicy.manageEvents` and `EventPolicy`; case events on the client timeline
    - `/calendrier` page: month and week views, create by click or drag, details, edit, delete, read-only deadlines; Morocco time on any computer (`lib/firm-time.ts`)
    - Verified on `mizan-dev`: 66 end-to-end API checks, 39 browser checks (one with a computer in New York time)
  - 64 unit tests, builds and lint in both apps

- **Day 9** (PRs #17, #18, #19 merged and deployed 22 Dec, PR #21 on 23 Dec)
  - Dashboard (PR #17): `GET /dashboard`, `/tableau-de-bord`, `?tab=` on `/dossiers/:id`, `?date=` on `/calendrier`. 14 API and 16 browser checks
  - Date → event (PR #18): "Créer l'audience" / "Créer le rendez-vous" / "Ajouter l'échéance" on the analysis card, `sourceDocument` on events, `GET /cases/:id/events`, "Agenda" tab. 41 API and 31 browser checks (the browser ones with hand-written AI results)
  - Notifications (PR #19): `NotificationScheduler`, `/notifications`, bell in the top bar. 41 API checks (two backends at once, no duplicate) and 22 browser checks
  - Case recommendations (PR #21): `POST /cases/:id/recommendations`, "Analyse IA" tab, `generateJson` interactive mode, repair of badly formed model answers (the document analysis benefits too). 18 API checks (one with a real upload analysed by the worker) and 24 browser checks; main model alone: 24 of 24 answers accepted on 3 cases
  - 101 unit tests, build and lint in both apps
  - Production, checked with curl only: `/health` OK, `/cases/:id/events`, `/notifications` and `/cases/:id/recommendations` answer 401 without a cookie (the last one through Vercel too)

- **Day 10** (PRs #23 to #29 and #31, merged and deployed 23 Dec)
  - Responsive (PR #23): sidebar → drawer, compact lists, calendar as a list on phones
  - Demo data (PR #24): `npm run seed:demo`, safe to run again, tested on `mizan-dev`
  - Assistant (PR #25): reads the neighbouring passages too; 24 of 24 right answers on the demo data (18 before)
  - README and architecture overview (PR #26), README followed from zero in a fresh clone
  - Slides, PDF and demo script (PR #27), demo played in Edge on the seeded data: upload 3 s, analysis ~10 s, answers 4–5 s, case analysis ~10 s
  - Public demo account (PR #29): box on the login page that fills in Imane's login, values set in Vercel
  - Production demo data seeded by Anas. Checked on the live site as Imane, in Edge: login with the box, 2 cases, her 6 documents "Analysé", `/users` refused (403)
  - 124 unit tests, build and lint in both apps
  - **Dashboard rebuilt with charts** (PR #31):
    - `GET /dashboard?period=`, 4 key figures with trends, "Aujourd'hui", 5 charts (workload per lawyer for admins only), latest activity, documents being analysed; every number opens its filtered list
    - demo data: a third lawyer (Maître Hicham Démo) and 16 cases over a year whose dates follow the day of the seed; run on `mizan-dev`, then on production by Anas
    - checked on `mizan-dev`: figures recounted for the 13 active accounts and 3 periods (1,740 comparisons), each figure equal to the list it opens (633), real API sign-in as a lawyer (own cases only, 404 and 403 elsewhere), 41 browser checks in Edge as admin; full charts, empty states and other roles' pages with faked answers
    - production, before the new demo data: browser sign-in as Imane in Edge, no error, own cases only, no "Charge par avocat", `/users` refused (403). After it: live demo checked by Anas
    - new pictures in the README and on slide 3 (PDF exported again)
  - Final checks: no secret in the whole git history, 0 known vulnerability in the production dependencies (`npm audit`), deployed API routes answer 401 without a cookie. Waking up Render took 43 s

- **UX fixes, step 0** (PR #33, merged and deployed 24 Dec; plan and findings in `docs/06-ux-fixes.md`)
  - Playwright smoke tests for the three roles (25 pass), screenshot and layout script, local volume data (`npm run seed:volume`, run on `mizan-dev`)
  - The review's 15 items checked (2 partly done already), 13 more problems found
- **UX fixes, batch 1 "Trust"** (PR #33, merged and deployed 24 Dec; on the live site only the login page was checked: it wakes the server, no error): waking server notice, lists without cut columns, Arabic text and font, form buttons on a phone, documents marked "Indexé" only once they can be found. Details and checks at the end of `docs/06-ux-fixes.md`
- **UX fixes, batch 2 "Finding your way"** (PR #34, merged and deployed 24 Dec, checked on the live site with the demo account): search and "Nouveau" on every page (Ctrl + K), one page for the two AI searches, lists with sorting, count, URL and actions on several rows, message when the session expired. 59 browser tests, 124 unit tests, build and lint pass. Also fixed: a crafted login link could lead to another site
- **UX fixes, batch 3 "Case and document"** (PR #35, merged and deployed 24 Dec, checked on the live site with the demo account): case page with next hearing, deadline, team and quick actions on every tab; document shown next to its analysis, French summary of Arabic documents; passages and sources open the document at the highlighted passage; assistant with copy, rating and a foldable column. Checks and limits at the end of `docs/06-ux-fixes.md`
- **UX fixes, batch 4 "Calendar and polish"** (PR #36, merged and deployed 24 Dec, checked on the live site with the demo account): readable calendar tiles, "Liste" view starting today, court and room on hearings; dashboard with today first on a phone and the coming deadlines always shown; client form (used CIN or ICE, phone format, "Créer et ouvrir un dossier"); forms ask before losing what was typed; a deleted deadline can be brought back. Also fixed: requests that failed now and then with a 500 after a pause of a few seconds. Checks and limits at the end of `docs/06-ux-fixes.md`

- **UX fixes, batch 5 "Last details"** (PR #37, merged and deployed 24 Dec, checked on the live site with the demo account): upload of up to 10 files with drag and drop and a result per file, 40 px buttons and fields on touch screens, darker muted text, red and amber, faster dashboard. Checks and limits in `docs/06-ux-fixes.md`

- **Login page redesigned** (PR #39, merged and deployed 24 Dec, checked on the live site with the demo account): two columns, green side with the logo and what Mizan does, form with a button to show the password, demo account in one click. Details in the `/login` row of `03-architecture.md`. New browser tests in `frontend/e2e/ux-login.spec.ts`. Last full `ux` run: 96 passed, 2 failed because of the tests themselves; both fixed (20 of 20 each), the full run not repeated since

## Current feature (in progress)
**Brand kit** (branch `feat/brand-kit`, 25 Dec, not merged): new logo, Manrope titles, IBM Plex Sans Arabic, shared cards and headers, shorter demo section on the login page, share image and "install the app". Rules in `docs/brand/BRAND.md`.
- Checked on `mizan-dev`: core flows 21 of 21; UX suite 98 of 99, the last one was a mistake in the test, fixed and passed since (full run not repeated); 245 page and width combinations, none scrolls sideways
- Left: Anas looks at it, then PR and merge, then new pictures for the README and the slides (old logo and old screens)

**UX fixes:** the 5 batches are merged and live. Waiting for Anas's answer, nothing built yet:
- the production-readiness proposals P1 to P5 (end of `docs/06-ux-fixes.md`). Recommended now: P1 "Premiers pas", P4 "Aide", P5 "Confidentialité" (about 30 min). P4 and P5 need a public contact address
- faster lists and case pages on the live site: 2.3 to 3.1 s today, the target is 2 s. Ask for their data at the same time as the user, like the dashboard (about 10 min, about 0.5 s gained)

Two clicks of the demo script changed (already updated): in step 3 the button says "Ajouter l'audience", in step 4 a source opens the document. The pictures in the slides and the README show the old top bar, calendar, dashboard, case and document pages: take them again before the video.

**Goal:** rehearsal, backup video and submission. No code left to write unless the rehearsal finds a bug.

**Exact next step:** Anas rehearses on the live site with `docs/presentation/script-demo.md` (first remove what visitors added). Claude Code fixes what it finds, then ticks "Deployed and working" and "Presentation" in `02-scope.md`.

**Open bugs and decisions**
- No known bug
- Accepted limits:
  - when NVIDIA's main model fails (503 twice on 23 Dec), the backup model answers less completely: it left out the 10,000 DH of damages. In the demo, ask again
  - two people creating the same hearing at the same instant can both succeed
  - two different deadlines of one document on the same day: after adding the first, both say "Déjà dans les échéances" (add the second in the case)
  - a hearing moved to another day: the document's old date is offered again while it is in the future
  - reminders can be late when Render sleeps; a hearing added less than 7 days ahead notifies the whole team at once, its author included
  - a future hearing of an archived case still shows on the dashboard, as in the calendar (but sends no reminder)
  - dashboard: the trend of overdue deadlines is worked out from today's data (see "Dashboard" in `03-architecture.md`)
  - case recommendations: see "Known limits" in `03-architecture.md`; not checked at mobile width
- **Local DNS still fails on and off** (`querySrv` / `queryTxt ETIMEOUT` when the backend starts): set `1.1.1.1` in Windows
- `npm test` fails on `event-times.spec.ts` when the terminal path starts with a lowercase `c:\` (Vitest on Windows); from `C:\...` all 150 pass
- False "Cannot find module '@/…'" errors in VS Code after switching branches: "TypeScript: Restart TS Server"

## Next
All for Anas, on the deployed app, in this order (replaces the older lists of Days 4 to 9):
- [x] **Keep-alive ping:** `/health` every 10 minutes from an outside monitor, set up by Anas (24 Dec)
- [ ] **Clean up (for looks):** as admin, archive the test clients "Anas Amini" and "Rep 291637055" (fictional data, confirmed by Anas) and deactivate old test accounts. Archived clients stay visible with the status filter: never put real information in a client while the public demo is open
- [x] **Demo data:** run `npm run seed:demo` on production (`03-architecture.md`, "Deployment notes"), then wait until the 7 documents show "Analysé"
- [x] **Open the public demo:** in `/utilisateurs`, give Imane her own password; add `NEXT_PUBLIC_DEMO_EMAIL` and `NEXT_PUBLIC_DEMO_PASSWORD` in Vercel, redeploy (`03-architecture.md`, "Deployment notes"). Close it the day before the presentation
- [x] **New dashboard:** `npm run seed:demo` run again on production, live demo checked (Anas, 23 Dec)
- [ ] **Before the video, if it is recorded another day, and on the morning of the presentation:** run `npm run seed:demo` on production again, or "Aujourd'hui" is empty
- [ ] **First rehearsal** with `docs/presentation/script-demo.md`. It also checks the analysis card, the hearing, the assistant in French and Arabic, and the case analysis in production
- [ ] **Around the demo:**
  - "Lettre au client" in the lease case says "Déjà au calendrier" once the hearing exists
  - the bell says the analysis is finished (Imane's account)
  - the dashboard shows "Charge par avocat" as admin only; a lawyer's figures cover their own cases
  - Maître Yassine sees 6 cases: the accident case and 5 of the new ones
  - the app on a real phone, the new login page included
- [ ] **Reset** (end of the script), second rehearsal with a timer, then record the backup video and reset again
- [ ] **The day before the presentation:** close the public demo account (steps in `docs/presentation/script-demo.md`)
- [ ] **Submission:** GitHub link, live URL, presentation, video; the lawyer's login sent privately, never in the repo (the assistant's is on the login page)
- [ ] **After the challenge:** deactivate the demo accounts
- Never tested: giving a document back to the queue when Render stops mid-analysis (look for "analysis interrupted, back in the queue" in its logs). If it fails, the document is picked up again after 10 minutes
- Test data added in `mizan-dev` on 20 Dec: accounts "Test IA Avocat A/B" and "Test IA Assistant" (`test-ia-…@mizan.test`), case `DOS-2026-0008` "Test pipeline IA (Day 6)" with ~10 documents. Deactivate the accounts if they get in the way. On 21 Dec "Test IA Avocat B" got a random password during the Day 7 API tests: reset it in `/utilisateurs` to use it. Same for "Maître Hicham Démo" in `mizan-dev` (23 Dec)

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
| 20 Dec 2026 | AI summaries and key points in the **document's language** (Arabic document → Arabic summary) | faithful to the source; translating legal wording adds errors |
| 20 Dec 2026 | Arabic PDFs: **known limitation**, no heuristic; README/slides say to use DOCX; OCR on the roadmap | the heuristic only partly fixed the text; the demo's Arabic files are DOCX |
| 20 Dec 2026 | Document text goes to NVIDIA's free API: accepted for **demo data only**; "self-hosted or contracted model" on the roadmap | $0 budget; real client files would breach professional secrecy |
| 20 Dec 2026 | The documents' status is the queue: an in-process worker claims the oldest `UPLOADED` document atomically with a run id, one at a time; every write is conditional on the run id | survives restarts with nothing in memory; no double run when Render's old and new instances overlap; a document deleted mid-run is never rewritten. BullMQ stays on the roadmap |
| 20 Dec 2026 | Worker started from `main.ts`, not from a lifecycle hook | `npm run seed` boots the same modules and must never analyse documents (possibly in production) |
| 20 Dec 2026 | Stuck runs: 10-min limit, then requeued; FAILED after 3 attempts; shutdown gives the current document back | a crash or restart never leaves a document in `PROCESSING` forever, and a broken document can't loop |
| 20 Dec 2026 | Loose zod schema for the model + our own `sanitizeAnalysis` | `withStructuredOutput` validates against the schema: one odd value would fail the whole document |
| 20 Dec 2026 | The AI fills `category` only when it's still empty at the end of the run; `aiCategory` always stored; the card says when they differ | the lawyer's choice always wins |
| 20 Dec 2026 | Re-analysis only after FAILED (and with text), by anyone who may edit the document; 10/min per user, keyed on the user id | protects the free quota; IP keys don't work behind Vercel |
| 20 Dec 2026 | Long documents: first 9,000 + last 3,000 characters; the card says so | a judgment's ruling and signature dates are at the end; one call per document |
| 20 Dec 2026 | AI timeout 150 s with 1 retry (was 45 s in the plan) | the free endpoint took up to 165 s for a short document on 20 Dec |
| 20 Dec 2026 | Keep Qwen (`qwen/qwen4-35b-a3b`), with reasoning on | all 8 demo files right; the backup model wasn't faster and labelled dates worse; reasoning off wasn't faster in one test |
| 20 Dec 2026 | Vitest unit tests for costly pure functions only (`sanitizeAnalysis`, `prepareDocumentText`); the rest stays manual | a silent bug there would show wrong hearing dates; no Nest or DB test setup in the MVP |
| 20 Dec 2026 | Lists poll every 5 s and the detail page every 3 s only while an analysis is pending; paused when the tab is hidden, stop after 3 minutes | statuses change live without websockets, and a forgotten tab doesn't keep calling Render |
| 21 Dec 2026 | Vector search with our own `$vectorSearch` on a Mongoose `DocumentChunk` model, not `@langchain/mongodb` | `@langchain/mongodb` 1.3 depends on the `mongodb` 6 driver, Mongoose 9 on `mongodb` 7: a second driver and connection, or a type cast. LangChain still does the splitting, the embeddings class and (Day 8) the LCEL chain |
| 21 Dec 2026 | Indexing is a second queue in the same worker (`indexedAt` + its own claim fields), after the analysis, not part of the analysis run | documents analysed before Day 7 are indexed automatically (no backfill script); an embedding failure never throws away a 75-s LLM analysis |
| 21 Dec 2026 | Documents whose AI analysis FAILED are indexed too, when they have text | still searchable when the LLM is down |
| 21 Dec 2026 | Indexing failures: AI service errors → retry after 10 min, not counted; unusable vectors, database errors, crashes → counted, 3 max; pause until the next tick after any failure | a real NVIDIA outage (400 "DEGRADED", not retried by LangChain) would have failed every document for good within minutes under a plain 3-attempt rule; one call a minute during an outage |
| 21 Dec 2026 | Chunks upserted on a unique `(document, chunkIndex)`; `case`/`document` stored as ObjectIds; no title or client in chunks | a repeated run can't duplicate; results look the document up, so titles are current and deleted documents never show |
| 21 Dec 2026 | Chunks of 1,000 characters, 150 overlap, French and Arabic sentence separators, leading punctuation stripped, max 200 per document | the splitter moves a sentence's full stop to the next chunk; 200 × ~8 KB keeps the free 500 MB cluster safe |
| 21 Dec 2026 | `POST /search/semantic` (not GET), 20/min per user; the question is never logged | the question stays out of access logs and browser history; each search costs an AI call |
| 21 Dec 2026 | Query embedding: 10 s timeout, 1 retry; indexing: 30 s, 4 retries | someone waits for a search (~20 s worst case instead of minutes when NVIDIA hangs); indexing runs in the background |
| 21 Dec 2026 | `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS` have defaults (like `LLM_MODEL`) | Render needs no new variable, so a deploy can't fail at startup |
| 21 Dec 2026 | Vector index created by `scripts/create-vector-index.ts`, once per database; the backend warns at startup if it's missing | `$vectorSearch` on a missing index returns nothing and no error; the script refuses an index with other dimensions |
| 21 Dec 2026 | No minimum score yet; the score is only a tooltip on `/recherche` | to be chosen from measured scores (Atlas reports `(1 + cosine) / 2`); a number means nothing to a lawyer |
| 21 Dec 2026 | `lib/api.ts` shows the backend's message for 503 too, and only for NestJS-shaped bodies (`statusCode` matching) | "La recherche IA est indisponible…" instead of "Serveur indisponible"; Render's own wake-up 503 keeps the generic text |
| 21 Dec 2026 | Don't switch embedding provider during the 21 Dec NVIDIA outage; switch at the start of Day 8 if it's still down | no other NVIDIA embedding model is available to our key; the code already waits and retries; switching costs ~2–3 h and a second third party for the text |
| 22 Dec 2026 | Embeddings switched to **Jina** (`jina-embeddings-v3`, 1024 dimensions), NVIDIA kept behind `EMBEDDING_PROVIDER`; the LLM stays on NVIDIA | NVIDIA's embeddings still down after a night; Jina is free (10 million tokens), handles French and Arabic, and fits the existing index. Text and questions now also go to Jina (demo data only) |
| 22 Dec 2026 | Each document stores the model that indexed it (`indexModel`); any other value = hidden from the search and queued again | vectors of two models can't be compared: a switch re-indexes by itself instead of giving wrong results |
| 22 Dec 2026 | No minimum score: documents more than 0.10 below the best one are left out, and a best score under 0.60 shows a warning (replaces "No minimum score yet") | measured scores overlap ("testament", in no document, 0.616; the right answer to "audience" 0.590), so a fixed limit would hide good results |
| 22 Dec 2026 | Chunks of documents that no longer exist are removed at each start of the worker | a crash at the wrong moment left a deleted document's text in the database (found by a test) |
| 22 Dec 2026 | LLM switched to **`nvidia/nemotron-3.5-super-vl-120b-a12b`**, reasoning off, for the analysis and the chat (replaces "Keep Qwen") | Qwen stopped answering; Super got 8/8 demo files right in 6–15 s and answers chat questions in 2–4 s |
| 22 Dec 2026 | Automatic backup model (`LLM_FALLBACK_MODEL`, Nemotron Lightning), our own loop instead of LangChain's `withFallbacks`; 60 s timeout per try (was 150 s) | free models go down one at a time; `withFallbacks` switches without a word, we log it; both models still fit under the worker's 10-min limit |
| 22 Dec 2026 | Analysis prompt: no date computed from a contract's duration; `DEADLINE` only for something to do in time | the new models added a lease end date the document never states, and called signatures deadlines |
| 22 Dec 2026 | Chat: one complete JSON answer, no streaming; 25 s per model, no retry | answers take 2–4 s; citations can be checked before anything is shown |
| 22 Dec 2026 | An old answer is hidden when the user loses access to any case the AI read for it, cited or not | it may quote that case's documents, and the AI sometimes uses a passage without citing it |
| 22 Dec 2026 | A conversation's case filter is fixed; another case = a new conversation | the history of one case never mixes with another's documents |
| 22 Dec 2026 | Chat: the AI never calculates a total, duration or date the documents don't write | the backup model added a wrong total nobody asked for (89,850 for 90,350 DH) |
| 22 Dec 2026 | Calendar: an event linked to a case is visible only to people with access to that case (participants outside the case don't see it) | seeing the event would reveal the case |
| 22 Dec 2026 | No `DEADLINE` event type: deadlines stay in the case and are shown read-only in the calendar | one source of truth, nothing stored twice |
| 22 Dec 2026 | Assistant conversations are private to their author, even from the admin | a chat is personal work; answers can quote any of the user's cases |
| 22 Dec 2026 | An event's case is fixed at creation; events have no `client` field | moving an event would change who can see it; the client is the case's |
| 22 Dec 2026 | Participants of a case event must have access to the case | they would be invited to something they can't see |
| 22 Dec 2026 | The calendar shows and reads times on Morocco's clock as a fixed UTC+0, not the browser's time zone | a computer abroad, or without the Sept 2026 time zone update, would show a 9:30 hearing at another hour |
| 22 Dec 2026 | Event times need an offset, otherwise 400 | the server must never guess a time zone for a hearing |
| 22 Dec 2026 | `GET /users/assignable` (names and roles of active colleagues) open to assistants | they plan meetings and pick participants too |
| 22 Dec 2026 | "Créer l'audience" opens the event form pre-filled instead of creating the event in one click | the date comes from the AI and must be checked; some documents give no time |
| 22 Dec 2026 | Deadlines found by the AI get "Ajouter l'échéance" too | reuses the deadline form and API; gives the dashboard and reminders real deadlines |
| 22 Dec 2026 | Analysis notifications go to the uploader only; hearings and deadlines to the case's team | 8 uploads would be 8 notifications for everyone |
| 22 Dec 2026 | Reminders: our own 60-s timer that creates what is due and missing, not `@nestjs/schedule` | catches up after Render slept; Nest crons would also start inside `npm run seed` |
| 22 Dec 2026 | Dashboard hearings have no end date; deadlines only from ongoing cases | the demo hearings are a month away; nobody works on closed cases |
| 22 Dec 2026 | The case's events tab is called "Agenda", not "Audiences" | it also lists meetings and reminders |
| 22 Dec 2026 | A second hearing on the same day is refused only when it is created from a document (case + type + day, checked in the service, no unique index) | the convocation, the letter and the invoice announce the same hearing; two real hearings on one day stay possible by hand |
| 22 Dec 2026 | A reminder stays due from its moment until the event; the event's start is part of its unique key | sent late rather than never when Render slept; a moved hearing is announced again |
| 22 Dec 2026 | Notifications store facts, the frontend writes the French text when the bell opens | "demain" becomes "aujourd'hui" the next day |
| 23 Dec 2026 | Case recommendations read the document summaries, on a click, and are not stored | one AI call for a whole case; a stored result would go out of date without a word |
| 23 Dec 2026 | A closed case can be analysed, an archived one can't | an appeal is possible after a judgment; archived = read-only everywhere |
| 23 Dec 2026 | No "Créer l'échéance" button on a suggestion | the AI gives no reliable date there; dates come from the document analysis |
| 23 Dec 2026 | 45 s per model for the case analysis (planned: the chat's 25 s) | the answer is longer; both models still fit under Vercel's 120 s |
| 23 Dec 2026 | Badly formed model answers are repaired in `generateJson`, not refused | the main model wrote about one answer in three as text on some cases, and the weaker backup answered instead |
| 23 Dec 2026 | The case analysis never compares amounts or counts months | it raised false alerts (90,000 DH "inconsistent" with 6 × 15,000) |
| 23 Dec 2026 | The assistant also reads the passages just before and after the best ones (12 chosen, 24 at most) instead of only 8 | a list of claims cut between two passages gave 10,000 DH and silently left out 90,000 DH. Bigger passages would mean indexing everything again and less precise sources |
| 23 Dec 2026 | Public demo account on the login page: the assistant only, values set in Vercel, not in the repo | visitors had no way to try the app; an assistant can do the least damage, and the box can be removed without a code change |
| 23 Dec 2026 | Dashboard figures and charts for every role, on their own cases; only "Charge par avocat" stays admin only (replaces "stats = admin only") | a lawyer needs to see how their own cases are doing; the access rule already limits the numbers |
| 23 Dec 2026 | Recharts through shadcn Charts; Recharts is loaded after the urgent part of the page | asked for by Anas; the library is big and today's hearings must not wait for it |
| 23 Dec 2026 | Trends as differences, not percentages | "+200 %" for 1 → 3 cases says nothing |
| 23 Dec 2026 | Dashboard filters live in the URL of the lists | a number opens exactly what it counts, and "Back" works |
| 23 Dec 2026 | The 16 ordinary demo cases have no documents, and their dates follow the day of the seed | the assistant's demo answers and the AI quota don't change; "Aujourd'hui" is never empty on the day of a demo |
| 24 Dec 2026 | Playwright smoke tests and a volume seed, local only (tests were in LATER) | asked for by Anas for the UX fixes: each batch must be checked for the three roles, on realistic lists |
| 24 Dec 2026 | Hosting: free keep-alive ping now, Render's $7 instance on the day a real firm uses the app | $0 budget; the free plan's hours cover one service that never sleeps |
| 24 Dec 2026 | One search place: "Assistant IA" with two modes, Réponse and Passages (batch 2) | three separate searches confused; the Documents field stays a filter by words |
| 24 Dec 2026 | A document is "indexed" only once the vector search returns it, checked in the background | Atlas needs about 10 s; the assistant used to say "Je ne trouve pas" with no warning |
| 24 Dec 2026 | Actions on several rows call the ordinary route once per row, no bulk route | each record keeps its own access check, history entry and refusal; 20 rows at most |
| 24 Dec 2026 | Lists sort by a fixed list of columns, French alphabetical order | anything else is refused (400), and accents don't push names to the end |
| 24 Dec 2026 | Words typed in a list are in the URL, questions to the AI never | reload and "Back" keep the list; a question can hold confidential facts |
| 24 Dec 2026 | Citations and passages open the extracted text, not the page of the PDF | works for PDF and Word, without a new library; the browser's PDF viewer can't highlight |
| 24 Dec 2026 | Word files are converted by the backend (`mammoth`) and shown in a frame that can run and load nothing | the file comes from an upload: it must never act inside the app |
| 24 Dec 2026 | "Résumé en français" translates the summary, on demand, and is stored | same content as the original, one AI call per document; a missing key point is refused |
| 24 Dec 2026 | What to highlight in a passage is found by plain code, not by the AI | instant and free; between French and Arabic it finds only dates and amounts |
| 24 Dec 2026 | Ratings of answers are private, like the conversation | nobody, the admin included, reads a colleague's questions |
| 24 Dec 2026 | Deleting a deadline: no question, "Annuler" for 10 s, which adds it again | a question before every deletion is soon clicked without reading |
| 24 Dec 2026 | Calendar: finished deadlines hidden by default, short titles for hearings | what is left to do must be seen first; the color already says "Audience" |
| 24 Dec 2026 | Dashboard deadlines: half of the 8 places kept for the coming 7 days | with many late ones, the week's deadlines never appeared |
| 24 Dec 2026 | Phone numbers saved as `+212 6 12 34 56 78`, only when typed or changed | one way of writing; opening a client must not change it |
| 24 Dec 2026 | The backend keeps idle connections open 120 s (Node's default: 5 s) | the frontend reused a connection just as it closed: a 500 now and then (26 of 60 tries after a 6 s pause, 0 after the fix) |
| 24 Dec 2026 | Several files = one ordinary upload each, one after the other | each keeps its own checks and result; Render's small memory never holds more than one file |
| 24 Dec 2026 | 40 px controls on touch screens only (`pointer: coarse`), not below a width | tablets need them too; the desktop keeps its compact lists |
| 24 Dec 2026 | Muted text, red and amber slightly darker than the first brand colors | amber text had a contrast of 3.2:1, the minimum is 4.5:1 |
| 24 Dec 2026 | Dashboard charts drawn when they come on screen; 10 database connections kept open | five charts at once froze the page for half a second; opening connections took up to 0.9 s |
| 24 Dec 2026 | Arabic font as a file in the repo, limited to Arabic letters | Google's Arabic fonts also bring Latin letters, which would mix with Inter |
| 24 Dec 2026 | The demo account signs in with one click (before: it filled in the form) | one step less for a visitor; the warning about fictional documents stays above the button |

## Open questions / blockers
- ~~Qwen down~~ (22 Dec, every call timed out): replaced by Nemotron Super, with a backup model
- ~~NVIDIA embeddings down~~ (since 21 Dec ~17:20): switched to Jina on 22 Dec. The LLM is still on NVIDIA (another model since 22 Dec)
- **Jina free key:** 10 million tokens in total (the 8 demo files cost ~4,500) and about 100 requests a minute; a 429 is retried by the worker
- Official submission date: not announced (working to 29 Dec 2026)
- (Qwen, replaced on 22 Dec) Qwen 4 used one odd Arabic word in a chat answer, and once in a Day 6 summary ("العلوية" for "العلنية"); the prompt rule "reprends les termes juridiques exacts" fixed the summary. Arabic chat answers with Nemotron Super were right in the Day 8 checks
- **NVIDIA latency:** 6–15 s per short document with Nemotron Super (22 Dec), but it changes from day to day (Qwen: 4 s, then 15–165 s, then nothing). For the live demo, pre-upload the documents and upload only one live
- Day 1 took two calendar days; Day 9 coded on 23 Dec, six days before the hard cap: on schedule
- ~~Arabic PDFs: decision on Day 6~~: known limitation (20 Dec)
- ~~Render env before merging Day 5~~: `CLOUDINARY_*` + `CLOUDINARY_FOLDER=mizan` set on Render (19 Dec)
- Automated browser checks with Edge: use `--inprivate --disable-sync --disable-extensions`. A plain new profile signs in with the computer's Microsoft account and syncs it by itself (22 Dec; those profiles were deleted)
- Windows Git Bash mangles Arabic arguments passed to `curl.exe`: test Arabic requests with Node `fetch` scripts instead
- Local DNS: worked again on 19 Dec, failing on and off since 22 Dec (see "Current feature")
- ~~The case list scrolls sideways below ~1100 px~~: fixed on Day 10 (PR #23)
- Next 16 dev shows a console error "Could not validate … instant navigation" on every page (dev only, there before Day 4): look at it if it ever shows in production
- ~~Login rate limit behind Vercel~~: fixed on Day 3 (keyed on the email, 429 confirmed in production)
- ~~Deployed app only checked with curl~~: browser click-through of the deployed app done by Anas (18 Dec)
