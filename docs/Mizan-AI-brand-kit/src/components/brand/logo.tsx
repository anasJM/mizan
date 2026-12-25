import { useId, type SVGProps } from "react";

/**
 * Mizan AI logo, drawn inline (no network request, always sharp).
 *
 * <Logo />                                  horizontal lockup, for light backgrounds
 * <Logo tone="on-dark" />                   on charcoal or very dark surfaces
 * <Logo tone="on-emerald" />                on solid emerald (white tile)
 * <Logo variant="stacked" />                tile above the name (login, covers)
 * <Logo variant="icon" />                   app tile only (collapsed sidebar, avatars)
 * <Logo variant="symbol" />                 M + pivot without the tile (watermarks)
 *
 * Size it with height only, e.g. className="h-8 w-auto". Minimum sizes: horizontal 120 px wide,
 * stacked 64 px tall, icon 16 px. Keep clear space of a quarter of the tile height around it.
 * Pass aria-hidden when a visible "Mizan AI" text sits right next to it.
 */

type LogoVariant = "horizontal" | "stacked" | "icon" | "symbol";
type LogoTone = "default" | "on-dark" | "on-emerald" | "flat" | "mono";

type LogoProps = Omit<SVGProps<SVGSVGElement>, "viewBox" | "children"> & {
  variant?: LogoVariant;
  tone?: LogoTone;
  /** Accessible name. Defaults to "Mizan AI". */
  title?: string;
};

const M_PATH =
  "M21 85L21 22L35 22L60 62.2L85 22L99 22L99 85L85 85L85 47.37L61.6 85L58.4 85L35 47.37L35 85Z";
const PIVOT_PATH = "M60 88.5L73.3 103.9L46.7 103.9Z";
/** Places the symbol inside the 120 × 120 tile. */
const SYMBOL_IN_TILE = "translate(60 60.5) scale(0.66) translate(-60 -62.95)";

const HORIZONTAL = {
  viewBox: "0 0 423.12 120",
  tileX: 0,
  mizan: "M148.9 85.2V34.8H157.44L174.1 68.26L190.76 34.8H199.3V85.2H190.41V55.1L175.78 85.2H172.42L157.79 55.1V85.2ZM208.75 42.15V33.75H218.27V42.15ZM208.75 85.2V47.4H218.27V85.2ZM224.22 85.2V84.01L242.77 55.66H226.32V47.4H257.47V48.59L238.99 76.94H256.77V85.2ZM272.52 86.25Q268.46 86.25 265.64 84.69Q262.82 83.14 261.37 80.53Q259.92 77.92 259.92 74.77Q259.92 72.14 260.73 69.97Q261.53 67.81 263.33 66.14Q265.13 64.48 268.18 63.36Q270.28 62.59 273.19 62Q276.09 61.4 279.76 60.86Q283.44 60.31 287.85 59.65L284.42 61.54Q284.42 58.18 282.81 56.61Q281.2 55.03 277.42 55.03Q275.32 55.03 273.04 56.05Q270.77 57.06 269.86 59.65L261.25 56.92Q262.69 52.23 266.64 49.29Q270.6 46.35 277.42 46.35Q282.43 46.35 286.31 47.89Q290.19 49.43 292.19 53.21Q293.31 55.31 293.52 57.41Q293.73 59.51 293.73 62.1V85.2H285.4V77.43L286.59 79.04Q283.82 82.86 280.62 84.55Q277.42 86.25 272.52 86.25ZM274.55 78.76Q277.18 78.76 278.98 77.83Q280.78 76.91 281.85 75.72Q282.92 74.53 283.3 73.72Q284.04 72.18 284.16 70.13Q284.28 68.09 284.28 66.72L287.08 67.42Q282.85 68.12 280.22 68.59Q277.6 69.06 275.99 69.45Q274.38 69.84 273.15 70.29Q271.75 70.85 270.89 71.5Q270.04 72.14 269.63 72.91Q269.23 73.69 269.23 74.63Q269.23 75.92 269.88 76.85Q270.52 77.78 271.72 78.27Q272.91 78.76 274.55 78.76ZM327.54 85.2V67.35Q327.54 66.06 327.4 64.04Q327.26 62.03 326.52 60Q325.79 57.97 324.13 56.6Q322.46 55.24 319.42 55.24Q318.19 55.24 316.79 55.62Q315.39 56.01 314.17 57.11Q312.94 58.22 312.16 60.35Q311.37 62.48 311.37 66.02L305.91 63.43Q305.91 58.95 307.73 55.03Q309.55 51.11 313.21 48.7Q316.87 46.28 322.43 46.28Q326.88 46.28 329.68 47.78Q332.48 49.29 334.03 51.6Q335.59 53.91 336.25 56.41Q336.92 58.91 337.06 60.98Q337.2 63.05 337.2 63.99V85.2ZM301.71 85.2V47.4H310.18V59.93H311.37V85.2Z",
  ai: "M359.6 85.2 376.08 34.8H386.24L402.72 85.2H395.33L380.11 39.07H382.03L366.95 85.2ZM368.03 73.75V67.11H394.32V73.75ZM410.42 85.2V34.8H417.52V85.2Z",
};

const STACKED = {
  viewBox: "0 0 199.38 178.4",
  tileX: 39.6875,
  mizan: "M3.5 176.4V140.4H9.6L21.5 164.3L33.4 140.4H39.5V176.4H33.15V154.9L22.7 176.4H20.3L9.85 154.9V176.4ZM46.25 145.65V139.65H53.05V145.65ZM46.25 176.4V149.4H53.05V176.4ZM57.3 176.4V175.55L70.55 155.3H58.8V149.4H81.05V150.25L67.85 170.5H80.55V176.4ZM91.8 177.15Q88.9 177.15 86.89 176.04Q84.88 174.93 83.84 173.06Q82.8 171.2 82.8 168.95Q82.8 167.08 83.38 165.53Q83.95 163.97 85.24 162.79Q86.53 161.6 88.7 160.8Q90.2 160.25 92.28 159.82Q94.35 159.4 96.98 159.01Q99.6 158.62 102.75 158.15L100.3 159.5Q100.3 157.1 99.15 155.97Q98 154.85 95.3 154.85Q93.8 154.85 92.18 155.57Q90.55 156.3 89.9 158.15L83.75 156.2Q84.78 152.85 87.6 150.75Q90.43 148.65 95.3 148.65Q98.88 148.65 101.65 149.75Q104.43 150.85 105.85 153.55Q106.65 155.05 106.8 156.55Q106.95 158.05 106.95 159.9V176.4H101V170.85L101.85 172Q99.88 174.72 97.59 175.94Q95.3 177.15 91.8 177.15ZM93.25 171.8Q95.13 171.8 96.41 171.14Q97.7 170.47 98.46 169.62Q99.23 168.78 99.5 168.2Q100.03 167.1 100.11 165.64Q100.2 164.18 100.2 163.2L102.2 163.7Q99.18 164.2 97.3 164.54Q95.43 164.88 94.28 165.15Q93.13 165.43 92.25 165.75Q91.25 166.15 90.64 166.61Q90.03 167.08 89.74 167.62Q89.45 168.18 89.45 168.85Q89.45 169.78 89.91 170.44Q90.38 171.1 91.23 171.45Q92.08 171.8 93.25 171.8ZM131.1 176.4V163.65Q131.1 162.72 131 161.29Q130.9 159.85 130.38 158.4Q129.85 156.95 128.66 155.97Q127.48 155 125.3 155Q124.43 155 123.43 155.28Q122.43 155.55 121.55 156.34Q120.68 157.12 120.11 158.65Q119.55 160.18 119.55 162.7L115.65 160.85Q115.65 157.65 116.95 154.85Q118.25 152.05 120.86 150.32Q123.48 148.6 127.45 148.6Q130.62 148.6 132.62 149.68Q134.62 150.75 135.74 152.4Q136.85 154.05 137.32 155.84Q137.8 157.62 137.9 159.1Q138 160.58 138 161.25V176.4ZM112.65 176.4V149.4H118.7V158.35H119.55V176.4Z",
  ai: "M154 176.4 165.78 140.4H173.03L184.8 176.4H179.53L168.65 143.45H170.03L159.25 176.4ZM160.03 168.22V163.47H178.8V168.22ZM190.3 176.4V140.4H195.38V176.4Z",
};

const TONES: Record<
  LogoTone,
  {
    tile: string | null; // null = brand gradient
    m: string;
    pivot: string | null; // null = pivot gradient
    name: string;
    ai: string;
    symbolM: string;
    symbolPivot: string;
  }
> = {
  default: { tile: null, m: "#FFFFFF", pivot: null, name: "#1C1917", ai: "#059669", symbolM: "#064E3B", symbolPivot: "#059669" },
  "on-dark": { tile: null, m: "#FFFFFF", pivot: null, name: "#FFFFFF", ai: "#34D399", symbolM: "#FFFFFF", symbolPivot: "#34D399" },
  "on-emerald": { tile: "#FFFFFF", m: "#064E3B", pivot: "#059669", name: "#FFFFFF", ai: "#34D399", symbolM: "#FFFFFF", symbolPivot: "#34D399" },
  flat: { tile: "#064E3B", m: "#FFFFFF", pivot: "#34D399", name: "#1C1917", ai: "#059669", symbolM: "#064E3B", symbolPivot: "#059669" },
  mono: { tile: "#1C1917", m: "#FFFFFF", pivot: "#FFFFFF", name: "#1C1917", ai: "#1C1917", symbolM: "#1C1917", symbolPivot: "#1C1917" },
};

export function Logo({ variant = "horizontal", tone = "default", title = "Mizan AI", ...props }: LogoProps) {
  // Unique gradient ids, so several logos on one page (or a hidden mobile copy) never clash.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const t = TONES[tone];
  const hidden = props["aria-hidden"] === true || props["aria-hidden"] === "true";
  const a11y = hidden ? {} : { role: "img", "aria-label": title };

  if (variant === "symbol") {
    return (
      <svg viewBox="21 22 78 81.9" xmlns="http://www.w3.org/2000/svg" {...a11y} {...props}>
        <path d={M_PATH} fill={t.symbolM} />
        <path d={PIVOT_PATH} fill={t.symbolPivot} />
      </svg>
    );
  }

  const tileFill = t.tile ?? `url(#${uid}-tile)`;
  const pivotFill = t.pivot ?? `url(#${uid}-pivot)`;
  const tile = (x: number) => (
    <g transform={`translate(${x} 0)`}>
      <rect width="120" height="120" rx="27" fill={tileFill} />
      {t.tile === null && <rect width="120" height="120" rx="27" fill={`url(#${uid}-sheen)`} />}
      <g transform={SYMBOL_IN_TILE}>
        <path d={M_PATH} fill={t.m} />
        <path d={PIVOT_PATH} fill={pivotFill} />
      </g>
    </g>
  );
  const defs = (t.tile === null || t.pivot === null) && (
    <defs>
      <linearGradient id={`${uid}-tile`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#0E8A62" />
        <stop offset="0.55" stopColor="#065F46" />
        <stop offset="1" stopColor="#043B2D" />
      </linearGradient>
      <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.1" />
        <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={`${uid}-pivot`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#6EE7B7" />
        <stop offset="1" stopColor="#34D399" />
      </linearGradient>
    </defs>
  );

  if (variant === "icon") {
    return (
      <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" {...a11y} {...props}>
        {defs}
        {tile(0)}
      </svg>
    );
  }

  const L = variant === "stacked" ? STACKED : HORIZONTAL;
  return (
    <svg viewBox={L.viewBox} xmlns="http://www.w3.org/2000/svg" {...a11y} {...props}>
      {defs}
      {tile(L.tileX)}
      <path d={L.mizan} fill={t.name} />
      <path d={L.ai} fill={t.ai} />
    </svg>
  );
}
