# 04 — Status

> Claude Code updates this file at the end of every session ("fin de session"), then commits and pushes. Lives in the repo at `docs/04-status.md`.

**Last updated:** 15 Dec 2026
**Current day in plan:** Day 0 (planning done, no code yet)
**Finish by:** 29 Dec 2026 at the latest (official deadline not announced yet)
**Deployed URLs:** frontend: not yet · backend: not yet

## Done
- Challenge brief extracted (01)
- Scope, roles & access, day-by-day plan decided (02)
- Architecture, data model, AI design, brand and conventions decided (03)
- `CLAUDE.md` written for the repo, with the session routine

## In progress
- Nothing yet

## Next (Day 1)
- [ ] Create GitHub repo `mizan`; put files 01–04 in `docs/` and `CLAUDE.md` at the root; first commit + push (then start Claude Code in the repo)
- [ ] Scaffold NestJS (`backend`) and Next.js + Tailwind + shadcn/ui (`frontend`); apply the brand colors and Inter font
- [ ] Create MongoDB Atlas free cluster, Cloudinary account, NVIDIA API key
- [ ] `.env.example` in both apps + env validation in NestJS
- [ ] Health endpoint (`GET /health`) that reads from the DB; frontend page that calls it through the `/api` rewrite
- [ ] Deploy backend to Render and frontend to Vercel; confirm it works online
- [ ] Fill in the "Commands" section of `CLAUDE.md`
- [ ] AI spike script (LangChain.js): `ChatOpenAI` pointed at NVIDIA, a first `NvidiaEmbeddings` class, and one `withStructuredOutput` test, using a French and an Arabic sample. Record chosen `LLM_MODEL`, `EMBEDDING_MODEL`, `EMBEDDING_DIMENSIONS` in 03-architecture.md, and whether the model supports structured output (if not, use the JsonOutputParser fallback)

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

## Open questions / blockers
- Official submission date: not announced (working to 29 Dec 2026)
