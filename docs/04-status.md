# 04 — Status

> Claude Code updates this file at the end of every session ("fin de session"), then commits and pushes. Lives in the repo at `docs/04-status.md`.

**Last updated:** 17 Dec 2026 (end of Day 2)
**Current day in plan:** Day 2 done (17 Dec) → next is Day 3 (Clients)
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

## In progress
- Nothing

## Next (Day 3: Clients)
- [ ] Anas: change the prod admin password (it was shown in the Day 2 chat) and click through the deployed app in a browser (lawyer view, deactivation)
- [ ] Fix the login rate-limit key behind Vercel (see blockers)
- [ ] `ActivityLog` schema + `ActivityService.log()` (used by clients now, cases and documents later)
- [ ] Client schema (PERSON/COMPANY, fullName, companyName?, cin?, ice?, contact fields, status, createdBy), `ClientPolicy` (any signed-in role may create/edit/archive)
- [ ] `GET/POST/PATCH /clients`, `PATCH /clients/:id/archive` (+ unarchive), `GET /clients/:id/history`; list with `q` + status filter
- [ ] `/clients` page (search, filter, create dialog) and `/clients/[id]` (info, edit, archive, cases placeholder, history timeline); add "Clients" to the sidebar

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

## Open questions / blockers
- Official submission date: not announced (working to 29 Dec 2026)
- Qwen 4 used one odd Arabic word in a chat answer: check Arabic RAG answers on Day 8, switch to the backup LLM if weak
- Day 1 took two calendar days, but Day 2 was finished the same day: back on schedule
- **Login rate limit behind Vercel:** with `trust proxy 1`, the backend sees Vercel's server IP, not the visitor's, so the 5-logins-per-minute limit may be shared by everyone using the deployed app. Fix on Day 3 (e.g. key the limit on IP + email, or trust Vercel's forwarded IP)
- The deployed app has only been checked with curl; a browser click-through by Anas is still to do
