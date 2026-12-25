# Mizan AI — brand kit for the app

Everything the Next.js app needs to apply the brand guidelines. The folders mirror the repo:
copy each one to the place shown, or let Claude Code do it with `CLAUDE-CODE-PROMPT.md`.

| In this kit | Goes to | What it is |
|---|---|---|
| `app/favicon.ico` | `frontend/src/app/` | Browser tab icon (16, 32, 48 px) |
| `app/icon.svg` | `frontend/src/app/` | Sharp tab icon for modern browsers |
| `app/apple-icon.png` | `frontend/src/app/` | iPhone / iPad home screen (180 px, square: iOS rounds it) |
| `app/manifest.ts` | `frontend/src/app/` | "Install app" support with name, colours and icons |
| `app/opengraph-image.jpg` + `.alt.txt` | `frontend/src/app/` | Preview card when a link is shared (LinkedIn, WhatsApp, X…) |
| `public/brand/*.svg` | `frontend/public/brand/` | All logo versions, vector |
| `public/brand/png/` | `frontend/public/brand/png/` | PNG logos for emails, Word, slides; `mizan-logo-email.png` for signatures |
| `public/brand/icons/` | `frontend/public/brand/icons/` | App icons 192 / 512 and the Android "maskable" icon |
| `public/brand/pattern/` | `frontend/public/brand/pattern/` | Zellige: repeating tiles (CSS) and two full sheets (print) |
| `src/components/brand/logo.tsx` | `frontend/src/components/brand/` | `<Logo />` component, every variant |
| `src/components/brand/pivot.tsx` | `frontend/src/components/brand/` | `<Pivot />`, `<PivotDivider />`, `<PivotLoader />` |
| `src/lib/fonts.ts` | `frontend/src/lib/` | Inter + Manrope + IBM Plex Sans Arabic, ready for the layout |
| `src/fonts/ibm-plex-sans-arabic/` | `frontend/src/fonts/` | Arabic font files (Arabic letters only) + licence |
| `src/styles/brand.css` | `frontend/src/styles/` | Brand colours, font stacks, gradient, zellige, loader animation |
| `BRAND.md` | `docs/brand/` | Brand rules for Claude Code |
| `tokens/tokens.json` | `docs/brand/` | Every value: colours, type scale, radius, logo sizes |

## Logo versions

| File | Use it on |
|---|---|
| `mizan-logo-primary` | White or light backgrounds. The default |
| `mizan-logo-primary-on-dark` | Charcoal or very dark backgrounds |
| `mizan-logo-primary-on-emerald` | Solid emerald (white tile) |
| `mizan-logo-primary-stacked` / `-stacked-white` | Square spaces: login, covers, social avatars with text |
| `mizan-app-icon` | Tile alone: favicons, app icon, profile pictures |
| `mizan-symbol` / `-white` / `-black` | M + pivot without the tile: watermarks, embroidery |
| `…-flat` | One flat colour, no gradient: stamps, engraving, cheap printing |
| `mizan-logo-primary-black` | Black only: fax, photocopies |

Retired: `mizan-logo-horizontal*` and `mizan-logo-stacked*` (the older versions without the tile).
Use `mizan-logo-primary*` instead.

## Quick use

```tsx
import { Logo } from "@/components/brand/logo";
import { PivotLoader } from "@/components/brand/pivot";

<Logo className="h-8 w-auto" />                          // sidebar
<Logo variant="icon" className="size-8" />               // collapsed sidebar
<Logo variant="stacked" tone="on-emerald" className="h-28 w-auto" />  // login panel
<PivotLoader label="Analyse du document…" showLabel />  // AI analysis in progress
```

```tsx
// src/app/layout.tsx
import { fontVariables } from "@/lib/fonts";
export const metadata = { metadataBase: new URL("https://your-domain"), /* … */ };
<html lang="fr" className={fontVariables}>
```

```css
/* end of src/app/globals.css */
@import "../styles/brand.css";
```

New Tailwind classes: `bg-brand-deep`, `text-brand-accent`, `bg-brand-tint`… (deep, accent, action,
bright, mint, tint, charcoal), `font-display`, `bg-brand-gradient`, `bg-zellige`,
`bg-zellige-on-emerald`, `ar-text`, `animate-pivot`.

## Notes
- Tested on Next.js 16 + Tailwind CSS 4: the kit builds, the logos render, Latin text uses Inter,
  titles use Manrope and Arabic letters use IBM Plex Sans Arabic.
- Set `metadataBase` to the real address, otherwise shared links show no preview image.
- For print, use the SVG files. CMYK values in the guidelines are approximate: ask the printer for a
  proof.
- The Arabic font is self-hosted on purpose: Google's version also contains Latin letters, which
  would replace Inter.
- Fonts are free (SIL Open Font License). The licence for the Arabic font files is included.
