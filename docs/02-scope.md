# 02 — Scope & Plan

## Constraints
- **Developer:** Anas, solo, junior full-stack developer
- **Deadline:** not announced yet. **Hard cap: 2 weeks**, so finish by **29 Dec 2026** at the latest
- **Time:** ~5 hours/day → plan for **10 working days (~50 h)**, with days 11–14 as buffer
- **Budget:** $0, free tiers only (AI, hosting, database, storage)
- **Experience:** has used Next.js, MongoDB/Mongoose and LLM APIs in real projects. **NestJS is new**, so allow extra time on Days 1–2 and keep NestJS patterns standard (modules, controllers, services, DTOs, guards).
- **Workflow:** Claude Code only, for planning and coding (rules and session routine in `CLAUDE.md`). `docs/` in the repo is the single source of truth. A normal claude.ai chat is used only for the presentation and for learning concepts.

## Product
**Name:** Mizan (ميزان, "the scale", the symbol of justice). Full name: **Mizan AI**.

**One sentence:** a French-language web platform where staff at a Moroccan law firm manage clients, cases, documents and hearings, and where AI reads every uploaded document (FR/AR) so they can get summaries, find information and ask questions across their cases' files.

**Tenancy:** **one law firm** (single tenant). Multi-firm SaaS is on the roadmap.

## Target users
- One Moroccan law firm (cabinet d'avocats)
- UI language: **French only**
- Documents: **French and Arabic** (AI must handle both; answers in the language of the question)
- Accounts are created by the admin (no public sign-up)

## Roles & access
**Access rule:** Admin sees everything. **Lawyers and assistants only see the cases they are assigned to**, plus those cases' documents, deadlines, events and AI results. Clients are shared across the firm.

| Action | Admin | Lawyer (Avocat) | Assistant |
|---|---|---|---|
| Manage users & roles | ✅ | ❌ | ❌ |
| Create / edit / archive clients | ✅ | ✅ | ✅ |
| Create cases, assign lawyers & assistants | ✅ | ✅ | ❌ |
| View / edit cases | all | assigned only | assigned only (edit deadlines, events, documents) |
| Change case status, archive case | ✅ | assigned only | ❌ |
| Upload & organize documents | ✅ | assigned cases | assigned cases |
| AI (summaries, semantic search, assistant chat, recommendations) | all docs | assigned cases | assigned cases |
| Calendar (hearings, meetings, reminders) | all | own + assigned cases | own + assigned cases |
| Dashboard figures and charts | all cases | assigned cases | assigned cases |
| Dashboard: workload per lawyer | ✅ | ❌ | ❌ |

## The core loop (the demo must show this)
Login → open a client → create a case and assign a lawyer and an assistant → upload documents (FR + AR) → AI classifies and summarizes each one → on the assistant page, ask a question and get an answer with sources → an extracted hearing date becomes a calendar event with a reminder → it shows up on the dashboard.

---

## MUST (MVP; the challenge fails without these)
**Core**
- [x] Auth: secure login, JWT in httpOnly cookie, roles Admin / Lawyer / Assistant, role guards + case-access checks (case access: Day 4), admin creates and manages users
- [x] Clients: create, edit, archive; **client history = automatic activity timeline** (created, updated, archived, case opened, document added, status changed…) shown on the client page together with the client's cases
- [x] Cases: create, assign lawyers and assistants, status tracking, deadlines (add / complete / overdue highlight)
- [x] Documents: upload PDF/DOCX **to a case** (every document belongs to a case in the MVP), organize by category + tags, keyword search
- [x] Calendar: hearings, meetings, reminders; **month/week view** (react-big-calendar) + create/edit dialog
- [x] Dashboard (tableau de bord):
  - everyone, on their own cases: 4 key figures with trends, hearings & meetings of today and tomorrow, overdue / upcoming deadlines, charts (cases by status and type, new cases, deadlines per week), latest activity, documents being analysed
  - admin only: workload per lawyer

**AI (chosen features)**
- [x] **Summarize + classify on upload**: one pipeline extracts text, detects language, assigns a category, writes a summary + key points, and extracts important dates
- [x] **Semantic search + RAG chat**: one **global assistant page** ("Assistant IA") that answers questions over all documents the user can access, citing its sources; optional case filter dropdown. A semantic search page shows matching excerpts.

**Delivery**
- [ ] Deployed and working (Vercel + Render + MongoDB Atlas + Cloudinary)
- [x] README with installation instructions
- [x] Architecture overview (diagram + short text)
- [x] Seeded demo data (`npm run seed:demo`): one user per role, clients, cases, and **realistic fake FR & AR documents** (clearly fictional names, generated for the demo)
- [ ] **Presentation in French**, 5–10 min, + AI demo (and a recorded backup video in case the live demo fails). Slides and demo script written (`docs/presentation/`); rehearsal and backup video left

## SHOULD (after the Must list works end to end)
- [x] **Case recommendations**: on a case page, "Analyse IA" reads the case's document summaries, deadlines and status and suggests next steps, missing documents and risks (labelled as suggestions, not legal advice)
- [x] **Workflow automation**: when the AI extracts a date from a document (e.g. a convocation with a hearing date), propose "Créer l'audience" → opens the event form pre-filled, to check before saving (the date comes from the AI). Hearings and deadlines are then announced automatically.
- [x] **Notifications** (bonus): in-app bell; scheduled job creates notifications for upcoming hearings/deadlines (D-1, D-7) and when a document finishes AI processing
- [x] **Responsive design** (bonus): usable on mobile/tablet (sidebar → drawer, tables → cards)

## LATER (not in this MVP; present as the roadmap)
- Multi-firm SaaS (firmId on every collection, firm sign-up)
- Legal letter generation
- Documents attached directly to a client (without a case)
- Chat tab inside each case
- Multi-language UI (Arabic RTL, English)
- Docker, CI/CD pipeline, automated tests
- OCR for scanned PDFs (also the fix for Arabic PDFs, which extract badly; DOCX works)
- Self-hosted or contracted AI model for real client documents (professional secrecy: the MVP sends document text to NVIDIA's and Jina's free APIs, demo data only)
- Email/SMS notifications, password reset by email
- Refresh tokens, 2FA, audit exports
- Background job queue (BullMQ + Redis) instead of in-process processing
- Long-document map-reduce summarization

---

## Day-by-day plan (~5 h/day)
| Day | Goal (done = works on the deployed version) |
|---|---|
| 1 | Repo + `docs/` + `CLAUDE.md`, NestJS + Next.js skeleton, Atlas cluster, Cloudinary, env files. Deploy "hello" end to end. **AI spike** with LangChain: chat + embeddings + structured output on one FR and one AR sample |
| 2 | Auth: User schema, login, JWT cookie, roles guard, seed admin, login page, app layout (sidebar, Mizan branding), admin user management |
| 3 | Clients: CRUD + archive + activity log, clients list & detail pages (with history timeline) |
| 4 | Cases: CRUD, assign lawyers & assistants, case-access checks, status, deadlines, case list & detail pages |
| 5 | Documents: upload to Cloudinary, attach to case, list/filter, keyword search. **Generate the fake FR/AR demo documents** (6–8 files) |
| 6 | AI pipeline 1: text extraction → classify + summarize + extract dates → shown on document page (processing → ready) |
| 7 | AI pipeline 2: chunking + embeddings + vector index, semantic search endpoint & page |
| 8 | RAG chat (global assistant page with sources) · Calendar (events CRUD + month/week view) |
| 9 | Dashboard · SHOULD: date → event automation, notifications, case recommendations |
| 10 | Responsive pass, seed demo data, README, architecture diagram, French slides, record backup demo |
| 11–14 | Buffer: fix bugs first, then one LATER item (letter generation is the easiest win) |

**If time runs short:** drop case recommendations and notifications first. Keep the core loop intact.

## Fake demo documents (Day 5)
Clearly fictional names and parties, realistic Moroccan legal format:
- FR: contrat de bail commercial, convocation à l'audience (with a hearing date), requête introductive d'instance, jugement de première instance, correspondance avec le client, facture d'honoraires
- AR: استدعاء للجلسة (convocation with a date), مقال افتتاحي للدعوى (requête)
- Save as text-based PDF/DOCX (not scanned images, since OCR is out of scope)

## Presentation (French, 5–10 min)
1. Le problème (cabinets marocains, documents FR/AR, outils dépassés): 1 min
2. Mizan en une phrase + rôles: 1 min
3. Démo live de la boucle principale: 4–5 min
4. Architecture + IA (pipeline, RAG, permissions, choix techniques): 2 min
5. Roadmap (LATER list) + conclusion: 1 min

## Bonus points targeted
- Semantic search using embeddings ✅ (from RAG)
- RAG implementation ✅
- Advanced AI workflows ✅ (upload pipeline + date → event automation)
- Notification system (SHOULD)
- Responsive design (SHOULD)
