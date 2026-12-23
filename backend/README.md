# Mizan AI: backend

NestJS 12 API. Installation and environment variables: see the [main README](../README.md#installation). Design: [architecture overview](../docs/architecture-overview.md).

| Command | What it does |
|---|---|
| `npm run start:dev` | API on http://localhost:3001, restarts on change |
| `npm run build`, `npm run start:prod` | Production build and start |
| `npm test` | Unit tests |
| `npm run lint` | Lint |
| `npm run seed` | Creates the first admin from `SEED_ADMIN_*` |
| `npm run seed:demo` | Adds the demo accounts, cases and documents; safe to run again |
| `npx tsx scripts/create-vector-index.ts` | Creates the vector search index, once per database |
| `npx tsx scripts/analyze-file.ts <file>` | Runs the AI analysis on a local file |
| `npx tsx scripts/ask-files.ts "<question>" <files>` | Asks the assistant about local files |

`GET /health` answers `{"status":"ok","db":"up"}` when the API and the database work.

One module per feature in `src/modules`: controller (routes), service (logic and access checks), DTOs (input rules) and schemas (MongoDB).
