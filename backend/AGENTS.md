# AGENTS.md (backend)

Project rules live in the root `CLAUDE.md` and in `docs/` (especially `docs/03-architecture.md`). If anything here conflicts with them, the root rules win.

## NestJS

This app uses NestJS 12, likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed in `.claude/skills/` and `.agents/skills/` (update with `npx @nestjs/skills add --agent all`). Load one when a task matches it.

Nest has first-party packages for many needs (config, mongoose, throttler, schedule, swagger, terminus…). Check them before adding another library or writing your own, but follow the stack already decided in `docs/03-architecture.md`.

Validation: this project uses **class-validator DTOs** with the global `ValidationPipe` (see `src/main.ts`), as `CLAUDE.md` requires. Zod is used for env validation and AI structured output, not for request bodies.

## ESM

Nest's packages are ESM only, and this project is ESM too:
- relative imports end in `.js` (e.g. `import { AppModule } from './app.module.js'`)
- `__dirname` doesn't exist; use `import.meta.dirname`
- tests (when added) run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`

## This project

- `src/main.ts`: creates the app (helmet, CORS to `FRONTEND_URL`, global `ValidationPipe`) and listens on `PORT` (**3001** by default) at `0.0.0.0`.
- `src/app.module.ts`: root module; loads and validates env (`ConfigModule`), connects MongoDB (`MongooseModule`), imports feature modules.
- `src/config/env.validation.ts`: zod schema for env vars; add a variable there when its feature lands, and to `.env.example`.
- `src/modules/<feature>/`: one module per feature (module → controller → service, plus DTOs and schemas). `health/` serves `GET /health`.
- Lint with oxlint (`npm run lint`); `no-explicit-any` is an error.
- Automated tests are out of scope for the MVP (LATER in `docs/02-scope.md`), except Vitest unit tests for pure functions where a silent bug would be costly (e.g. `modules/ai/document-analysis.spec.ts`, run with `npm test`). Test everything else manually and say how.
