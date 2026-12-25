import { Inter, Manrope } from "next/font/google";
import localFont from "next/font/local";

/**
 * Mizan AI brand fonts.
 *
 * Inter                 body text and interface
 * Manrope               page titles, section titles, big numbers (never body text)
 * IBM Plex Sans Arabic  every Arabic character (documents, AI answers, names)
 *
 * Usage in src/app/layout.tsx:
 *   import { fontVariables } from "@/lib/fonts";
 *   <html lang="fr" className={fontVariables}> ... </html>
 * The matching Tailwind families (font-sans, font-display) are defined in brand.css.
 */

export const inter = Inter({
  subsets: ["latin", "latin-ext"],
  variable: "--font-inter",
  display: "swap",
});

export const manrope = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--font-manrope",
  display: "swap",
});

// Self-hosted Arabic subset of IBM Plex Sans Arabic (SIL Open Font License, see ../fonts).
// It is limited to Arabic code points with unicode-range, so it can sit first in every font stack:
// Arabic letters use Plex, everything else falls through to Inter or Manrope.
// Why not next/font/google: Google's file also ships Latin letters, which would replace Inter.
// Why no automatic fallback: that fallback (Arial) has no range limit and would take over Latin text.
export const plexArabic = localFont({
  src: [
    { path: "../fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/ibm-plex-sans-arabic/ibm-plex-sans-arabic-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-plex-arabic",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0600-06FF, U+0750-077F, U+0870-088E, U+0890-0891, U+0897-08E1, U+08E3-08FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FE74, U+FE76-FEFC",
    },
  ],
});

export const fontVariables = `${inter.variable} ${manrope.variable} ${plexArabic.variable}`;
