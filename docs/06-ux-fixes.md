# 06 — UX fixes for production

> **Source of truth for the UX work** (one branch per batch). Every session starts by reading this file. Tick a box when the item is done and checked. The verified findings, estimates and batch plan are at the end ("Verification").

Mizan AI is finished and deployed (https://mizan-sable-five.vercel.app). A senior UX review found the issues below. Goal: fix them so the app is ready for real Moroccan law firms. Improve what exists; don't rebuild what already works (the brand, design tokens, accessible forms, empty states, mobile agenda and AI labels are good, keep them). Read CLAUDE.md and docs/ first.

## Step 0: Setup (one session)
- [x] 1. Create a branch `fix/ux-production`.
- [x] 2. Copy this whole message into docs/06-ux-fixes.md as a checklist. It is the source of truth: tick items as you finish them, so any session can resume after /clear.
- [x] 3. Add Playwright smoke tests for the core flows, run for each role (admin, lawyer, assistant): log in, dashboard loads, create a client, create a case, upload a document and wait until it's analyzed, ask the assistant a question, create a calendar event, and check that a lawyer can't open an unassigned case. They must pass before and after every batch.
- [x] 4. Extend the seed for realistic volume: 200 cases, 50 clients, long French names, Arabic titles, clients and file names, cases without documents, overdue deadlines.
- [x] 5. Verify each issue below at 1440, 1024 and 375 px (use subagents for screenshots to keep this context small). Mark any that are already fixed, and add anything else you find in the admin and lawyer views and the upload flow, which the review couldn't test.
- [x] 6. Show me the verified list with an effort estimate per item and the batch plan, then wait for my OK.

## P0: blocks trust or daily use
- [x] **1. Cold start:** login takes about 13 s with only a spinner (backend waking up). Propose hosting options (no-sleep instance, keep-alive ping, other host) and wait for my choice. Meanwhile: call a /health endpoint when the login page loads, and show "Démarrage du serveur…" with a progress hint if a request takes more than 3 s.
- [x] **2. Tables cut off** at about 1000 px: last column of Dossiers ("Prochaine échéance") and Clients ("Ville") is clipped, titles truncated. Define column priority per table; hide or merge low-priority columns as width shrinks; full text in a tooltip; no clipped content at 1024, 1280 and 1440 px.
- [x] **3. Mixed Arabic/French text:**
  - [x] Arabic file names show the extension first ("docx.name"): render the name and extension separately.
  - [x] Mixed lines such as "DOS-2026-0013 · <Arabic title>" display out of order: wrap every user- or AI-supplied value in `<bdi>` or give it `dir="auto"`, and isolate separators.
  - [x] Arabic values right-align inside French tables and one city is clipped: keep column alignment at the start, isolate the direction per value.
  - [x] Make a reusable `<BidiText>` component and use it everywhere user or AI text is shown.

## P1: daily efficiency
- [x] **4. Top bar:** remove the repeated page title (it shows in the top bar, the back link and the page title). Replace it with global search plus a command palette (Ctrl/⌘+K: jump to any client, case, document or page; actions such as "Nouveau dossier"), the "Nouveau" quick-create menu on every page, and notifications.
- [x] **5. Search features overlap** (Documents keyword search, Recherche, Assistant IA). Propose one clear model, for example the assistant returning an answer plus passages with Recherche as a mode inside it, or at least a "Demander à l'assistant" button on search results. Wait for my choice.
- [x] **6. Case page as a cockpit.** The header on every tab shows: client (as a link), status, next hearing (date, court, room), next deadline, team, last activity, and quick actions ("Ajouter un document", "Nouvelle échéance", "Planifier une audience", when the role allows). Tabs show counts ("Documents (2)"). Fill Aperçu with useful content: key dates, recent documents, recent activity.
- [x] **7. Document page:** an inline preview (PDF viewer; DOCX rendered or converted), with a wider AI panel beside it. Add a "Résumé en français" option for non-French documents, plus copy buttons. On mobile, the AI analysis comes before the metadata.
- [x] **8. Lists that scale:** column sorting, result count, server-side pagination, filters kept in the URL, an "Ajouté le" column for documents, and bulk actions where useful (archive, change status).
- [x] **9. Search results:** best-matching passage first, matched terms highlighted, short citations, a link that opens the document at the passage.
- [x] **10. Calendar:** readable month chips (time + short label, full details on hover or click), an Agenda/list view on desktop like the one on mobile, and court/room shown on hearings.
- [x] **11. Assistant:** the conversation list updates immediately (no "Aucune conversation" next to an answered conversation); a collapsible conversation column; copy and feedback buttons on answers; clicking a source opens the document at the cited passage.

## P2: polish and consistency
- [x] **12.** The main action is always top right in the page header (Clients, Dossiers, Documents, Calendrier, Dashboard).
- [x] **13.** Specific button labels ("Créer le client", "Créer le dossier"). Remove titles that repeat the tab name. Deleting a deadline offers "Annuler" (undo) instead of deleting immediately.
- [x] **14. Dashboard:** on mobile, "Aujourd'hui" comes before the stat cards. Deadline items don't truncate the case name awkwardly. Reduce the scroll length.
- [x] **15. Client form:** warn when the CIN already exists, format phone numbers, add a "Créer et ouvrir un dossier" shortcut.

## Production readiness (propose, then wait for my OK)
- [ ] First-time setup for a new firm (create users, import clients, open the first case).
- [ ] A help/support link, a clear message when the session expires, and a privacy page (Moroccan law 09-08).

## How to work
- Batches of up to 5 items, in order P0 → P1 → P2, one batch per session. Start each session by reading docs/06-ux-fixes.md.
- Backend changes are allowed only where an item needs them (health check, pagination, search ranking, French summary, case header data). Don't change access rules. Ask before adding any library.
- Reuse the existing components and tokens. New shared components go in components/ and are documented in docs/03-architecture.md.
- After each batch: Playwright tests, build and lint pass; after-screenshots of the pages you touched; tick the boxes in docs/06-ux-fixes.md; update docs/04-status.md; commit "fix(ux): <batch>"; then tell me exactly what to check in the browser.

## Definition of done
- [x] No clipped text or horizontal overflow at 375, 768, 1024 and 1440 px, with long names and Arabic text.
- [x] Arabic and French display correctly everywhere: file names, tables, mixed lines, AI output.
- [x] Every data view has loading, empty and error states; every action gives feedback; reversible actions can be undone.
- [x] Usable by keyboard throughout; Lighthouse accessibility ≥ 95 and performance ≥ 85 on the dashboard, case list and case detail.
- [ ] Pages load in under 2 s on a warm server; a cold start never leaves a bare spinner. *(24 Dec, local server: all but the admin's dashboard with every chart drawn, 2.2 s, and pages waiting for a file when the DNS failed. Live site, demo account, 6 loads each: dashboard 1.7 to 2.2 s, case list 2.4 to 3.4 s, case page 2.4 to 3.1 s, documents 2.3 to 3.1 s. The lists and the case page wait about 0.5 s for `GET /auth/me` before asking for their data: the dashboard no longer does; the waiting message was only tested with a simulated start)*
- [x] No console errors; each role sees only what it is allowed to see.

---

## Verification
Checked on 24 Dec 2026 on local production builds with the volume data: 47 page/role captures at 1440, 1024 and 375 px, layout measured at 1280 and 768 px too, and a script for behaviour (upload errors, expired session, keyboard, slow login). `npm run screens` in `frontend/` does the captures again.

**Baseline**
- Smoke tests: 25 of 25 pass (3 roles, 1 min 15 s). No console error on any page.
- Pages load in 0.5 to 1.8 s (local server and browser, remote Atlas). Not measured on the deployed app.
- Lighthouse, desktop settings, one run each: dashboard performance **83** (target 85) / accessibility 100; case list 98 / 96; case page 98 / 97.
- No page scrolls sideways at any width.

**Estimates** are Claude Code's working time, tests and captures included, not Anas's review time. Measured on step 0 (about 35 minutes in all). S = about 5 min, M = 10 to 15 min, L = 20 to 30 min.

### The review's items
| # | Verdict | What was found | Effort |
|---|---|---|---|
| 1 | Confirmed | The login page calls nothing when it opens; a 9 s login shows only the spinner in the button. The live server was awake during this check; waking up took 43 s on 23 Dec | S (screen), hosting: decision A |
| 2 | Confirmed, worse than reported | Dossiers: "Prochaine échéance" cut at **1440** (152 px) and, with "Statut", at **1280** (312 px); it fits at 1024. The Client column has no maximum width. Clients: "Ville" and "Statut" cut at 1024 and 768. Utilisateurs: "Actions" cut by a few pixels at 1280 and 768. Up to 33 cut texts without a tooltip on one page | M |
| 3 | Confirmed | Extension first on the document page, in the list and in the upload form. Arabic values pushed to the right in Dossiers, Documents, Clients (city) and the client page. "DOS-… · Arabic title" reads in the right order in the places seen, but 22 places join values with "·" and few isolate them. **New:** in the calendar, a long Arabic title loses its *first* word. **New:** Inter has no Arabic letters, so Arabic shows in a small, thin system font: add an Arabic font with `next/font` (no library) | L |
| 4 | Confirmed | Section name in the top bar, the back link and the menu. Main lists have no page title of their own. "Nouveau" only on the dashboard. `cmdk` is already installed | L |
| 5 | Confirmed | Three separate searches, no link between them | S to M: decision B |
| 6 | Confirmed | Header: client and status only. Aperçu about half empty at 1440. Tabs have no counts. Status shown twice (badge and menu) | L |
| 7 | Confirmed | No preview; the AI panel is a quarter of the screen; no copy button; on a phone the analysis starts about 65 % down the page | L: decision C |
| 8 | **Partly done already** | Server pagination: done. Filters in the URL: done for Dossiers and Documents, not Clients. "Ajouté le": done, hidden below 1280 px. Missing: sorting, count at the top, search words and page number in the URL, bulk actions | L |
| 9 | Confirmed, other cause | Passages are already sorted best first. But the 4 lines shown are the *start* of the passage: the letterhead, not the sentence that answers. Show the part that matches, highlighted | M |
| 10 | Confirmed | Times shown, titles cut ("09:30 Audience de plai…"), no case, court or room. No list on desktop. In week view at 1024 px some events show only their time | M |
| 11 | **Partly done already** | The list updates at once (12 ms after the answer). "Aucune conversation" can only show while the *first* answer is being written. Missing: folding the column, copy, feedback, opening the document at the passage | M |
| 12 | Partly | Right-aligned at 1440, but in the filter row. At 1024 it drops to the left on Clients, Dossiers and Documents | S, with item 4 |
| 13 | Partly | "Créer le dossier" is already right; "Créer" (client) and "Ajouter" (event, deadline) are vague. Titles repeat the tab in Aperçu, Échéances, Agenda, Analyse IA. Deleting a deadline **already asks** first; "Annuler" would replace the question | S |
| 14 | Confirmed | Phone: 4 figures first; page of 4,400 to 5,500 px. Case names cut from 1280 px down | M |
| 15 | Partly | A CIN already used is refused with a message on the field, but only after "Créer". No phone formatting, no shortcut to a case | S |

### Found during the check (not in the review)
| # | Problem | Severity | Effort |
|---|---|---|---|
| N1 | For 5 to 8 s after a document says "Indexé", the search and the assistant can't see it: the assistant answers "Je ne trouve pas cette information" with no warning. Atlas updates its vector index with a delay | High | S |
| N2 | Phone: the client, case and event forms are taller than the screen, and the submit button is hidden with nothing to say so | High | S |
| N3 | Phone calendar: the month list starts on the 1st. For a busy lawyer it is 4,900 to 12,500 px long, with today far down | High | S, with item 10 |
| N4 | Session expired: sent to the login page with **no message** | Medium | S |
| N5 | Phone: many buttons are 26 to 32 px high, some links 16 to 18 px (40 px is comfortable) | Medium | M |
| N6 | Phone: the case's "Analyse IA" tab is cut, with nothing to show that the tabs scroll | Medium | S, with item 6 |
| N7 | Dashboard: with many late deadlines, the 8 shown are all late; the "7 prochains jours" never appear | Medium | S, with item 14 |
| N8 | Escape or a click outside closes a filled form without asking (read in the code, not tested) | Medium | S |
| N9 | Upload: one file at a time, no drag and drop. Errors are clear (type, size, unreadable file) | Medium | M |
| N10 | Calendar: finished deadlines hide what is left to do; identical titles have no case reference | Medium | S, with item 10 |
| N11 | Contrast slightly too low on inactive tabs and one disabled button; the bell's number covers the bell | Low | S |
| N12 | Assistant: two passages of the same document have the same source label | Low | S, with item 11 |
| N13 | Keyboard: no "Aller au contenu" link, so 10 presses of Tab before each page's content | Low | S, with item 4 |

### Decisions (approved by Anas on 24 Dec: A1, B1, C and the batch plan)
**A. Cold start.** Render's free service sleeps after 15 minutes without traffic and takes about a minute to wake up ([Render, free plan](https://render.com/docs/free)).
| Option | Cost | Result |
|---|---|---|
| 1. Ping `/health` every 10 minutes from an outside service (free account to create) | $0 | Almost never asleep. The free plan gives 750 hours a month and a full month is 744, so only with **one** free service. Render says not to use it in production |
| 2. Render's paid instance | $7 a month ([prices](https://render.com/pricing)) | Never sleeps, nothing to change in the code |
| 3. Another host (Fly.io, Railway, Koyeb) | A few dollars a month, prices to confirm | Never sleeps, but a migration and new things to learn |

Recommended: option 1 now, option 2 on the day a real firm uses it. The waiting message is built in both cases.

**B. One search model.**
| Option | Result | Effort |
|---|---|---|
| 1. "Assistant IA" with two modes, **Réponse** and **Passages**; "Recherche" leaves the menu and its links redirect | One place to ask. The Documents field stays a simple filter by words | M |
| 2. Keep the pages, add "Demander à l'assistant" on the results | Quick, but still three places | S |

Recommended: option 1.

**C. Document preview, without a new library.** PDF: the browser's own viewer. DOCX: converted by `mammoth` (already installed) and shown in a sandboxed frame. "Open at the passage" goes to the passage highlighted in the extracted text, not inside the PDF page: that would need a PDF library. Assumed unless you say otherwise.

### Batch plan
| Batch (one session) | Items | Claude's time |
|---|---|---|
| 1. Trust | 1 (screen), 2, 3, N1, N2 | about 60 min |
| 2. Finding your way | 4 + N13, 5, 8, 12, N4 | about 75 min |
| 3. Case and document | 6 + N6, 7, 9, 11 + N12 | about 85 min |
| 4. Calendar and polish | 10 + N3 + N10, 13, 14 + N7, 15, N8 | about 60 min |
| 5. Last details, production | N5, N9, N11, dashboard performance, then the production-readiness proposals | about 45 min, without the proposals |

12 moves from P2 to batch 2, because it is the same code as item 4. 9 and 11 come with 7, because they open the document at a passage.

**Presentation:** each batch stays on its own branch until Anas merges it, so the live demo doesn't change before. Batches 2 to 4 move buttons that `docs/presentation/script-demo.md`, the slides and the screenshots show.

### Batch 1, done on 24 Dec
- **1.** The login page wakes the server when it opens; "Démarrage du serveur…" with a progress bar after 3 s, there and on every page. The 10-minute ping is set up (Anas, 24 Dec). Not seen on a real Render start yet, only simulated
- **2.** Fixed column widths in the four lists. Dossiers: the reference joins the title below 1280 px and the client below 1400 px; lawyers are under the client; "Mis à jour" is gone (it never fitted; the list is still sorted by it). Documents: category and date under the title below 1280 px, tags from 1400 px
- **3.** `BidiText`, `FileName`, `CaseName` everywhere; Arabic font; calendar titles keep their first word
- **N1.** "Indexé" now means that the search and the assistant really find the document (10 to 12 s after its text is stored); before that they say it isn't indexed yet, and the document page updates by itself
- **N2.** The buttons of every form stay visible on a phone
- **Checks:** 41 browser tests (25 smoke, 16 new), 124 unit tests, build and lint in both apps. 235 layout measures: no cut table, no cut text without a tooltip, no sideways scroll. No console error

### Batch 2, done on 24 Dec (merged and deployed, PR #34)
- **4.** Top bar: "Rechercher ou aller à" (Ctrl/⌘ + K), "Nouveau" and the bell on every page; the page title is written once, in the page. The palette finds clients, cases and documents (5 of each, archived ones too), pages, and what the role can create
- **5.** "Assistant IA" has two modes, Réponse and Passages. A passage search can become a question in one click. `/recherche` redirects to Passages
- **8.** Clients, Dossiers, Documents: sorting by column, or in the "Tri" menu (also on a phone). Number of results above every list. Search words, filters, order and page in the URL (not in a case's Documents tab). Several rows at once: archive clients; change the status of cases or archive them. A result message offers "Annuler" and names what was refused
- **12.** The main action is top right at every width on Clients, Dossiers, Documents, Calendrier and Utilisateurs. The dashboard has none of its own: "Nouveau" is just above, in the top bar
- **N4.** An expired session says so on the login page and brings the person back to the page they were on. Fixed on the way: a crafted link to the login page could lead to another site after signing in
- **N13.** "Aller au contenu" is the first stop of the Tab key
- **Limits:** rows are ticked from 768 px wide and on one page (20 rows) at a time; documents have no action on several rows; status, type and category are filters, not sortable columns
- **Checks:** 59 browser tests (25 smoke, 34 for batches 1 and 2, sign-ins included), 124 unit tests, build and lint in both apps. 246 layout measures: no cut table, no cut text without a tooltip, no sideways scroll. No console error. Sorting compared with the unsorted lists for the 3 roles (54 orders): same rows, right order. Slowest page 2.3 s (admin dashboard, for batch 5), the case list 1.8 s, the others 1.1 s or less

### Batch 3, done on 24 Dec (merged and deployed, PR #35)
- **6.** Case page: on every tab, the next hearing (date, time, place), next deadline, team, last activity, and three buttons to add a document, a deadline or a hearing (by role; none on an archived case). Counts on the tabs. "Aperçu" shows key dates, latest documents and activity. The status is written once
- **N6.** On a phone, the tab bar fades on the side where tabs are hidden
- **7.** Document page: the PDF or Word file on the left, the AI analysis on the right from 1280 px; on a phone the analysis comes first. "Résumé en français" for documents in another language, copy buttons
- **9.** Passages: the sentence that answers, with the words highlighted, and "Ouvrir au passage N"
- **11.** Assistant: a new conversation is listed as soon as its question is sent; the column folds; copy, "Réponse utile" / "pas utile"; a source opens the document at the passage, highlighted
- **N12.** Sources say which passage: "… · passage 4"
- **Limits:**
  - "at the passage" means in the extracted text, not on the page of the PDF
  - a Word file is shown with a simplified layout, without its headers and footers; on a phone a PDF is shown as text, with "Ouvrir" for the file
  - a question in French on an Arabic passage highlights only dates and amounts
  - the French summary is a translation made by the AI; names can be spelled in several ways ("Démo", "Dimo")
  - the ratings of answers are stored but shown nowhere yet
- **Checks:** 76 browser tests (25 smoke, 51 for batches 1 to 3, sign-ins included; the smoke flow now rates a real answer and opens its source at the passage, for the three roles), 136 unit tests, build and lint in both apps. 245 layout measures: no cut table, no sideways scroll, no console error. Case page figures compared with the full lists on 36 cases (3 roles): equal. A Word file with scripts, images and frames was tested against a real server: nothing left the browser. The PDF was seen in Edge only

### Batch 4, done on 24 Dec (merged and deployed, PR #36)
- **10, N10.** Month tiles: time, short title ("Audience de plaidoirie" → "Plaidoirie") and the end of the case's reference when there is room; type, full title, case, court and room in the tooltip and the details. Week view: the title of a half-hour event is readable from 1024 px. New "Liste" view. Finished deadlines are hidden until "Échéances terminées" is ticked
- **N3.** The list starts today; the days before are behind "Voir les jours passés", which says how many deadlines are late. Phone page of the busy test lawyer: about 2,500 px (4,900 to 12,500 before)
- **13.** "Créer le client", "Créer le compte", "Ajouter l'audience / le rendez-vous / le rappel", "Ajouter l'échéance". No card repeats its tab's name. A deleted deadline comes back with "Annuler" (10 s)
- **14, N7.** Phone: "Aujourd'hui" first, one swipes between the charts, 3 latest actions then "Voir les 8…"; about 3,000 px for a lawyer and 3,800 for the admin (4,400 to 5,500 before). Case names are written in full. Deadlines in two groups, late and next 7 days, always both when both exist
- **15.** The form says whose CIN or ICE it already is, with a link to the client; Moroccan phone numbers are written `+212 6 12 34 56 78`, and the search finds them however they are typed; "Créer et ouvrir un dossier" (admins and lawyers)
- **N8.** Escape, a click outside and the cross ask before losing what was typed, in the 7 forms; nothing closes a form while it is being saved
- **Also fixed, found by the tests:** a request sent after a pause of a few seconds could fail with a 500 (`main.ts`, idle connections); on a phone, the open tab of a case was pushed out of view when the counts arrived
- **Limits:**
  - in a narrow month tile (1024 px) long titles are still cut, and the reference isn't shown: hover or click
  - a restored deadline is a new one: its reminders start again, and a finished one is dated from the restoration
  - phone numbers saved before aren't rewritten, only shown the same way
  - leaving the page (browser's "Back", closing the tab) doesn't ask before losing a filled form
- **Checks:** 99 browser tests (25 smoke, 74 for batches 1 to 4, sign-ins included), 150 unit tests, build and lint in both apps. 245 layout measures: no cut table, no cut text without a tooltip, no sideways scroll. The dashboard's two groups checked against the API for the admin and a lawyer

### Batch 5, done on 24 Dec (merged and deployed, PR #37)
- **N9.** Up to 10 files at once, chosen or dropped anywhere on the window while the form is open. Each file shows its result; a refused one is named with the reason and can be sent again alone. With several files, each document takes its file's name, and the category and tags apply to all
- **N5.** On a touch screen, buttons, fields, menus and tabs are 40 px high; small links on their own have a 40 px tap area. Nothing changes with a mouse
- **N11.** Muted text, red and amber are slightly darker (at least 4.5:1, also on their light tint); the bell's number is beside the bell
- **Dashboard speed:** its data is asked for at the same time as the user; each chart is drawn when it comes on screen; the backend keeps 10 database connections open
- **Limits:**
  - files are sent one after the other (the free server has little memory) and the AI reads one document at a time, about 10 s each
  - titles can't be typed in the form for several files: "Modifier" on the document afterwards
  - names inside a sentence (history) keep their size on a phone, and in the lists the whole row is the tap area
  - a dashboard printed without scrolling shows grey blocks in place of the charts
- **Checks:** 112 browser tests (25 smoke, 87 for batches 1 to 5, sign-ins included; one real upload failed on this computer's DNS and passed when run again), 150 unit tests, build and lint in both apps. 245 layout measures: no cut table, no cut text without a tooltip, no sideways scroll, no console error
- **Lighthouse** (same settings as the baseline, but the computer ran at half its speed that evening, by Lighthouse's own benchmark): dashboard 62 / 64 / 65 before, 86 / 79 / 89 then 94 after; case page 93; case list 87 / 73 / 90. Accessibility 100 on the three pages. Blocking time of the dashboard: about 750 ms before, 100 to 300 after

## Production readiness: proposals (24 Dec, waiting for Anas's OK, nothing built)
Times are Claude Code's working time, tests included.

| # | Proposal | What it does | Time |
|---|---|---|---|
| P1 | **"Premiers pas" card** on the admin's dashboard | Four steps with a tick when done: create the team, add a client, open a case, upload a document. Each opens the existing form. Goes away once all are done, or with "Masquer" | about 10 min |
| P2 | **Change your own password** | Today only the admin sets passwords, so the admin knows everyone's. "Mon mot de passe" in the user menu (current one asked), and a new account must choose its own at the first sign-in | about 15 min |
| P3 | **Import clients** from a CSV file (Excel: "Enregistrer sous") | Model to download, preview with the errors and the CIN or ICE already used, then one ordinary creation per line. Reading .xlsx directly would need a library | about 20 min |
| P4 | **"Aide" page** in the user menu | The main tasks for each role, keyboard shortcuts, supported files, and "Contacter le support" (an address set in Vercel, like the demo account) | about 10 min |
| P5 | **"Confidentialité" page**, open without signing in | What is stored and why, who receives it (Vercel, Render, MongoDB Atlas, Cloudinary, NVIDIA, Jina), access rule, rights and contact. For the demo: "données fictives uniquement" | about 10 min |

The expired session message, also in the brief, was done in batch 2 (N4).

**Recommended:** P1, P4 and P5 now (about 30 min): visible in the demo, and they touch nothing that works. P2 next, and before any real firm: it changes the sign-in, so not in the last days before the presentation. P3 when a firm has a list to import.

**To decide with P4 and P5:** which contact address to show. It will be public.

**What a page can't solve (law 09-08), before any real client file.** To confirm with the CNDP or a lawyer, the sources are summaries and not the law itself:
- the firm must notify the CNDP before processing personal data; the CIN and sensitive data (health, offences) seem to need a prior authorization ([Upsilon Consulting](https://upsilon-consulting.com/cndp-loi-09-08-protection-donnees-personnelles-maroc/), [CNDP procedure](https://www.cndp.ma/wp-content/uploads/2025/07/CNDP_Procedure-de-Notification-des-traitements_20250724.pdf))
- servers abroad count as a transfer, allowed towards countries with sufficient protection, otherwise with the CNDP's authorization ([Upsilon Consulting](https://upsilon-consulting.com/transfert-international-donnees-personnelles-maroc/)). All of Mizan's services are abroad
- NVIDIA's and Jina's free APIs stay for demo data only: a contracted or self-hosted model first (already in the roadmap)
