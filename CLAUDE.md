# Mizan AI — Claude Code rules

AI-powered law firm management MVP for the MNH Technologie Hack&Hire challenge.
Solo junior developer, 2-week cap (finish by 29 Dec 2026). NestJS is new to me: briefly explain NestJS concepts the first time they appear.

Claude Code is used for **both planning and coding**. The `docs/` folder is the single source of truth.

## Always loaded

@docs/02-scope.md
@docs/04-status.md

## Read when needed

- `docs/01-challenge-brief.md`: the original challenge text
- `docs/03-architecture.md`: stack, schemas, access rules, AI design, pages, brand, conventions. **Read it before designing or building any feature.**

## Session routine

**At the start of a session:**

1. Check `docs/04-status.md` for what's done and what's next.
2. Propose the plan for this session's task (use plan mode for anything bigger than a small fix) and wait for my OK before writing code.

**During the session:**

- One feature at a time, end to end (schema → service → controller → UI).
- Tell me how to test each piece manually before moving on.

**At the end of a session** (when I say "fin de session", "end session" or "wrap up"):

1. Update `docs/04-status.md`: Done / In progress / Next, current day in the plan, deployed URLs, new decisions in the decisions log, blockers.
2. If the design changed (schemas, access rules, AI, pages), update `docs/03-architecture.md` too.
3. Commit everything with a Conventional Commit message and push.
4. Give me a 3-line summary: what's done, what's next, any blocker.

## Repo

- `backend/`: NestJS + Mongoose + LangChain.js
- `frontend/`: Next.js App Router + TypeScript + shadcn/ui + Tailwind + react-big-calendar
- `docs/`: project files 01–04, architecture diagram, slides, `demo-documents/`
- Frontend calls the backend through the Next.js rewrite `/api/*` → `BACKEND_URL` (same-origin, httpOnly cookie auth)

## Hard rules

- Stay inside the scope in `docs/02-scope.md`. If something seems missing, propose it and wait.
- **Access control:** every query for cases, documents, deadlines, events, search or AI results goes through `CaseAccessService.getAccessibleCaseIds(user)`. Admin sees all; lawyers and assistants only their assigned cases. Never trust a case ID from the request without checking it.
- **AI:** all model calls go through `AiService` (`backend/src/modules/ai/`), built with LangChain.js. Use current APIs (LCEL, scoped `@langchain/*` packages); no deprecated patterns, no agents. Embeddings use the custom `RetrievalEmbeddings` class (Jina or NVIDIA, passage/query mode). No API keys in the frontend.
- TypeScript strict, no `any`. NestJS: DTOs with class-validator for every input, business logic in services only.
- Archive, don't delete, clients and cases.
- UI text in **French**; code, file names, API paths and commits in English.
- Brand: for any UI or brand work, read `docs/brand/BRAND.md` first. Use the Logo component; never redraw or recolor the logo.
- UI follows the "Moderne & sobre" brand in `docs/03-architecture.md` (off-white, charcoal, emerald accent, Inter, Manrope for titles). Every list has loading, empty and error states. AI output shows "Généré par IA, à vérifier".
- Secrets only in `.env` (never committed); keep `.env.example` up to date in both apps.

## Git

- `main` is always deployable. One branch per feature (`feat/clients`, `feat/ai-pipeline`…), Conventional Commits, small commits.
- Before saying a task is done: it builds, lint passes, and I've been told how to test it manually.

## Commands

<!-- Fill in after scaffolding on Day 1 -->

- Backend dev: `cd backend && npm run start:dev`
- Frontend dev: `cd frontend && npm run dev`
- Seed demo data: `cd backend && npm run seed`

## Compact instructions

When compacting, keep: the current feature's goal, what's done, files changed, what's left (numbered), the exact next step, and open bugs or decisions. Drop exploration and long tool outputs.
