# 06 — UX fixes for production

> **Source of truth for the UX work** (branch `fix/ux-production`). Every session starts by reading this file. Tick a box when the item is done and checked. The verified findings, estimates and batch plan are at the end ("Verification").

Mizan AI is finished and deployed (https://mizan-sable-five.vercel.app). A senior UX review found the issues below. Goal: fix them so the app is ready for real Moroccan law firms. Improve what exists; don't rebuild what already works (the brand, design tokens, accessible forms, empty states, mobile agenda and AI labels are good, keep them). Read CLAUDE.md and docs/ first.

## Step 0: Setup (one session)
- [x] 1. Create a branch `fix/ux-production`.
- [x] 2. Copy this whole message into docs/06-ux-fixes.md as a checklist. It is the source of truth: tick items as you finish them, so any session can resume after /clear.
- [ ] 3. Add Playwright smoke tests for the core flows, run for each role (admin, lawyer, assistant): log in, dashboard loads, create a client, create a case, upload a document and wait until it's analyzed, ask the assistant a question, create a calendar event, and check that a lawyer can't open an unassigned case. They must pass before and after every batch.
- [ ] 4. Extend the seed for realistic volume: 200 cases, 50 clients, long French names, Arabic titles, clients and file names, cases without documents, overdue deadlines.
- [ ] 5. Verify each issue below at 1440, 1024 and 375 px (use subagents for screenshots to keep this context small). Mark any that are already fixed, and add anything else you find in the admin and lawyer views and the upload flow, which the review couldn't test.
- [ ] 6. Show me the verified list with an effort estimate per item and the batch plan, then wait for my OK.

## P0: blocks trust or daily use
- [ ] **1. Cold start:** login takes about 13 s with only a spinner (backend waking up). Propose hosting options (no-sleep instance, keep-alive ping, other host) and wait for my choice. Meanwhile: call a /health endpoint when the login page loads, and show "Démarrage du serveur…" with a progress hint if a request takes more than 3 s.
- [ ] **2. Tables cut off** at about 1000 px: last column of Dossiers ("Prochaine échéance") and Clients ("Ville") is clipped, titles truncated. Define column priority per table; hide or merge low-priority columns as width shrinks; full text in a tooltip; no clipped content at 1024, 1280 and 1440 px.
- [ ] **3. Mixed Arabic/French text:**
  - [ ] Arabic file names show the extension first ("docx.name"): render the name and extension separately.
  - [ ] Mixed lines such as "DOS-2026-0013 · <Arabic title>" display out of order: wrap every user- or AI-supplied value in `<bdi>` or give it `dir="auto"`, and isolate separators.
  - [ ] Arabic values right-align inside French tables and one city is clipped: keep column alignment at the start, isolate the direction per value.
  - [ ] Make a reusable `<BidiText>` component and use it everywhere user or AI text is shown.

## P1: daily efficiency
- [ ] **4. Top bar:** remove the repeated page title (it shows in the top bar, the back link and the page title). Replace it with global search plus a command palette (Ctrl/⌘+K: jump to any client, case, document or page; actions such as "Nouveau dossier"), the "Nouveau" quick-create menu on every page, and notifications.
- [ ] **5. Search features overlap** (Documents keyword search, Recherche, Assistant IA). Propose one clear model, for example the assistant returning an answer plus passages with Recherche as a mode inside it, or at least a "Demander à l'assistant" button on search results. Wait for my choice.
- [ ] **6. Case page as a cockpit.** The header on every tab shows: client (as a link), status, next hearing (date, court, room), next deadline, team, last activity, and quick actions ("Ajouter un document", "Nouvelle échéance", "Planifier une audience", when the role allows). Tabs show counts ("Documents (2)"). Fill Aperçu with useful content: key dates, recent documents, recent activity.
- [ ] **7. Document page:** an inline preview (PDF viewer; DOCX rendered or converted), with a wider AI panel beside it. Add a "Résumé en français" option for non-French documents, plus copy buttons. On mobile, the AI analysis comes before the metadata.
- [ ] **8. Lists that scale:** column sorting, result count, server-side pagination, filters kept in the URL, an "Ajouté le" column for documents, and bulk actions where useful (archive, change status).
- [ ] **9. Search results:** best-matching passage first, matched terms highlighted, short citations, a link that opens the document at the passage.
- [ ] **10. Calendar:** readable month chips (time + short label, full details on hover or click), an Agenda/list view on desktop like the one on mobile, and court/room shown on hearings.
- [ ] **11. Assistant:** the conversation list updates immediately (no "Aucune conversation" next to an answered conversation); a collapsible conversation column; copy and feedback buttons on answers; clicking a source opens the document at the cited passage.

## P2: polish and consistency
- [ ] **12.** The main action is always top right in the page header (Clients, Dossiers, Documents, Calendrier, Dashboard).
- [ ] **13.** Specific button labels ("Créer le client", "Créer le dossier"). Remove titles that repeat the tab name. Deleting a deadline offers "Annuler" (undo) instead of deleting immediately.
- [ ] **14. Dashboard:** on mobile, "Aujourd'hui" comes before the stat cards. Deadline items don't truncate the case name awkwardly. Reduce the scroll length.
- [ ] **15. Client form:** warn when the CIN already exists, format phone numbers, add a "Créer et ouvrir un dossier" shortcut.

## Production readiness (propose, then wait for my OK)
- [ ] First-time setup for a new firm (create users, import clients, open the first case).
- [ ] A help/support link, a clear message when the session expires, and a privacy page (Moroccan law 09-08).

## How to work
- Batches of up to 5 items, in order P0 → P1 → P2, one batch per session. Start each session by reading docs/06-ux-fixes.md.
- Backend changes are allowed only where an item needs them (health check, pagination, search ranking, French summary, case header data). Don't change access rules. Ask before adding any library.
- Reuse the existing components and tokens. New shared components go in components/ and are documented in docs/03-architecture.md.
- After each batch: Playwright tests, build and lint pass; after-screenshots of the pages you touched; tick the boxes in docs/06-ux-fixes.md; update docs/04-status.md; commit "fix(ux): <batch>"; then tell me exactly what to check in the browser.

## Definition of done
- [ ] No clipped text or horizontal overflow at 375, 768, 1024 and 1440 px, with long names and Arabic text.
- [ ] Arabic and French display correctly everywhere: file names, tables, mixed lines, AI output.
- [ ] Every data view has loading, empty and error states; every action gives feedback; reversible actions can be undone.
- [ ] Usable by keyboard throughout; Lighthouse accessibility ≥ 95 and performance ≥ 85 on the dashboard, case list and case detail.
- [ ] Pages load in under 2 s on a warm server; a cold start never leaves a bare spinner.
- [ ] No console errors; each role sees only what it is allowed to see.

---

## Verification
_To be filled in at step 0.5._
