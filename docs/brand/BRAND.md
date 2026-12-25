# Mizan AI — brand rules (for every UI change)

Short version of the brand guidelines (Charte graphique v1.0). Exact values live in `tokens.json`.
Read this before touching the logo, colours, typography or any visual element.

## Personality
Rigorous, clear, trustworthy, modern. Calm and expert, never flashy or "techy".
UI text is French, short and plain, with "vous". No jargon, no exclamation marks, no emoji.
AI output is always labelled: sparkle icon + emerald tint + "Généré par IA, à vérifier".

## Logo
- Use the `<Logo />` component (`@/components/brand/logo`), not `<img>`, inside the app.
  - Sidebar / header: `<Logo className="h-8 w-auto" />` (horizontal, default tone)
  - Collapsed sidebar, avatars, small spaces: `<Logo variant="icon" className="size-8" />`
  - Login and empty brand screens: `variant="stacked"`
  - On charcoal: `tone="on-dark"`. On solid emerald or the zellige panel: `tone="on-emerald"`
  - Watermark, no tile: `variant="symbol"`
- Files in `public/brand/` are for emails, PDFs, exports and anything outside React.
- Clear space: a quarter of the tile height on every side. Minimum: horizontal 120 px wide, stacked
  64 px tall, icon 16 px.
- Never: stretch, rotate, recolour the pivot, add shadows or outlines, put it on a busy photo, retype
  "Mizan AI" in a font as a fake logo.

## Colour
- 60 % light neutrals, 30 % charcoal text, 10 % emerald. One primary action per screen.
- Buttons, links, focus, selection: `--primary` #047857 (hover #065F46). White text on it.
- #059669 (brand-accent) is for the pivot, the word "AI", icons and large text only: 3.77:1 on white
  fails for small text.
- #34D399 (brand-bright) only on dark backgrounds.
- Status: success #059669, warning #D97706 for icons and fills / #B45309 (UI: --warning #A84C08) for
  text, error #DC2626 (UI: --destructive #C81E1E), info #0369A1. Same colour for the same status on
  every screen.
- The brand gradient (`bg-brand-gradient`) is for the logo tile, the login brand panel and print
  covers. Never for buttons, text, cards or page backgrounds.
- Keep the shadcn variables in `globals.css` as they are (they match `tokens.json` → `ui`).

## Typography
- Inter: body and interface (`font-sans`, the default). Tabular figures (`tabular-nums`) for amounts,
  dates and references.
- Manrope: page titles (h1, 800, 30/36), section titles (h2, 600, 24/32), big numbers on the
  dashboard (`font-display`). Never for body text or anything under 20 px.
- IBM Plex Sans Arabic: handled automatically for every Arabic character (it sits first in the font
  stacks with a unicode-range). Do not set it manually.
- Scale: 12 / 13 / 14 / 16 / 20 / 24 / 30 / 56. No more than three levels visible at once.
- Arabic text: `dir="auto"` on user or AI text, `ar-text` utility on Arabic paragraphs (line height
  1.7, no italics, no letter spacing), Western digits (0–9) in the UI, wrap Arabic values inside French
  lines in `<bdi>` so references and dates stay in order.

## Signature shape: the pivot
`<Pivot />`, `<PivotDivider />`, `<PivotLoader />` from `@/components/brand/pivot`.
Use for list bullets in long content, a section separator, and the loading state while the AI
analyses a document. Always pointing up, always emerald, never bigger than the logo next to it.

## Zellige pattern
`bg-zellige` (light) and `bg-zellige-on-emerald` (dark panel). Allowed: login brand panel, covers,
print, social images. Not allowed: behind body text, tables or forms inside the app, or as a large
coloured fill.

## Icons and imagery
- lucide-react only, stroke 1.75, sizes 16 / 20 / 24, one colour (charcoal, emerald when active).
  No filled or multicolour icons, no emoji.
- Screens with fictional demo data only. No gavels, scales of justice, robots, glowing brains or
  stock photos.

## Shape and space
4 / 8 px grid. Radius 8 / 12 / 16 px (`--radius` 0.625rem in the UI). Two shadow levels, both soft.
Lots of white space, thin borders.
