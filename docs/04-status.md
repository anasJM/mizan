# 04 — Status

> Claude Code updates this file at the end of every session ("fin de session"), then commits and pushes. Lives in the repo at `docs/04-status.md`.

**Last updated:** 18 Dec 2026 (end of Day 3)
**Current day in plan:** Day 4 (Cases) in progress, branch `feat/cases`. On schedule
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

## In progress
- Day 4: cases + `CaseAccessService` (branch `feat/cases`), in 4 slices: create/list/view → edit/status/archive → deadlines → client page + history filter

## Next (Day 4: Cases)
- [x] Anas: change the prod admin password (shown in the Day 2 chat); click through the deployed app (lawyer view, deactivation, create + archive a client and check its timeline). Done, confirmed 18 Dec
- [ ] Case schema (`reference` `DOS-2026-0001` unique, title, description?, client, assigned lawyers/assistants, type, status, court?, opposingParty?, deadlines[], createdBy), `CasePolicy`
- [ ] `CaseAccessService.getAccessibleCaseIds(user)` (`modules/access/`): admin = all, others = assigned cases; used by every case query
- [ ] Cases routes: list (status filter, only accessible cases), create (admin + lawyers), detail, edit, status change, archive (admin + assigned lawyer), assign lawyers/assistants, deadlines (add / complete / overdue)
- [ ] Activity: `CASE_OPENED` (with `client` + `case`) and `STATUS_CHANGED` entries; **client history hides entries whose `case` the reader can't access**
- [ ] Refuse new cases for an archived client; warn when archiving a client that still has open cases
- [ ] `/dossiers` list + `/dossiers/[id]` (Aperçu, Échéances tabs first); fill the "Dossiers" card on `/clients/[id]`; "Dossiers" in the sidebar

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

## Open questions / blockers
- Official submission date: not announced (working to 29 Dec 2026)
- Qwen 4 used one odd Arabic word in a chat answer: check Arabic RAG answers on Day 8, switch to the backup LLM if weak
- Day 1 took two calendar days; Days 2 and 3 were each finished the same day: on schedule
- ~~Login rate limit behind Vercel~~: fixed on Day 3 (keyed on the email, 429 confirmed in production)
- ~~Deployed app only checked with curl~~: browser click-through of the deployed app done by Anas (18 Dec)
