# Prompt for Claude Code

Unzip the kit into `docs/brand/` first (you get `docs/brand/Mizan-AI-brand-kit/`), then paste
everything below the line into Claude Code.

---

Apply the new Mizan AI brand kit to the frontend. The kit is in `docs/brand/Mizan-AI-brand-kit/`.
Start by reading its `README.md` and `BRAND.md`. Work on a new branch `feat/brand-kit`. Change only
what this task needs, don't refactor unrelated code.

**1. Copy the files into place**
- `app/*` → `frontend/src/app/` (replace the existing `favicon.ico`, `icon.svg`, `apple-icon.png`;
  add `manifest.ts`, `opengraph-image.jpg`, `opengraph-image.alt.txt`)
- `public/brand/` → `frontend/public/brand/` (same file names replace the old ones)
- `src/components/brand/`, `src/lib/fonts.ts`, `src/fonts/`, `src/styles/brand.css` → same paths
  under `frontend/src/`
- `BRAND.md` and `tokens/tokens.json` → `docs/brand/`
- Add one line to `CLAUDE.md`: "For any UI or brand work, read docs/brand/BRAND.md first."

**2. Fonts**
- In `frontend/src/app/layout.tsx`, use `fontVariables` from `@/lib/fonts` on `<html lang="fr">`.
  Remove the current Inter and local Noto Sans Arabic setup and delete the Noto font file if nothing
  else uses it.
- Add `@import "../styles/brand.css";` at the end of `globals.css` (adjust the path if needed).
  In `globals.css`, remove any old `--font-sans` / `--font-arabic` / `--font-inter` theme mappings that
  now conflict with `brand.css`. Keep every shadcn colour variable exactly as it is.
- Page titles (h1) use Manrope 800, 30/36; section titles (h2) Manrope 600, 24/32; big dashboard
  numbers `font-display`. Body text stays Inter. Check existing title classes so weights and sizes
  follow this scale.

**3. Logo**
- Replace every logo in the app (`<img src="/brand/…">`, the old lucide `Scale` placeholder if it is
  still anywhere, any hand-made "Mizan AI" text logo) with `<Logo />`, following BRAND.md:
  sidebar = horizontal, collapsed sidebar or mobile = `variant="icon"`, login brand panel =
  `variant="stacked" tone="on-emerald"` (or `tone="on-dark"` if the panel is charcoal).
- Search the whole frontend for the retired files `mizan-logo-horizontal*` and
  `mizan-logo-stacked*`. Replace any reference, then delete those files from `public/brand/`.

**4. Metadata**
- In `layout.tsx`: `metadataBase` from `process.env.NEXT_PUBLIC_SITE_URL` with
  `https://mizan-sable-five.vercel.app` as fallback, `title: { default: "Mizan AI", template:
  "%s · Mizan AI" }`, the existing French description, and `export const viewport = { themeColor:
  "#FAFAF9" }`. Don't add manual `<link rel="icon">` tags: the files in `app/` handle that.

**5. Brand details**
- While a document is being analysed by the AI, show `<PivotLoader label="Analyse du document…"
  showLabel />` instead of the current spinner. Keep other spinners as they are.
- If the login page has a decorative pattern on its brand panel, replace it with
  `bg-zellige-on-emerald`. Don't use the zellige anywhere else in the app.
- Arabic text shown from documents or AI answers: `dir="auto"`, the `ar-text` utility on Arabic
  paragraphs, `<bdi>` around Arabic values inside French lines.

**6. Check before you finish**
- `npm run build` passes with no new warnings.
- `/manifest.webmanifest`, `/opengraph-image.jpg`, `/icon.svg` and `/favicon.ico` load, and the tab
  shows the new icon.
- Take screenshots at 1440 px and 390 px wide of: login, dashboard, sidebar collapsed and expanded,
  a document with Arabic text. Confirm in DevTools (Computed → Rendered fonts) that French text is
  Inter, titles are Manrope and Arabic is IBM Plex Sans Arabic.
- No old logo file is still referenced (search for `/brand/` and check each path exists).
- Commit with Conventional Commits (`feat(brand): …`) and give me a short summary of what changed
  and anything you couldn't apply.
