import Image from "next/image";
import { cn } from "@/lib/utils";

type LogoVariant = "horizontal" | "stacked" | "icon";
type LogoBackground = "light" | "dark" | "emerald";

type LogoProps = {
  variant?: LogoVariant;
  /** Color of what the logo sits on; picks the matching file. */
  background?: LogoBackground;
  /** Height in px; the width follows the SVG's aspect ratio. */
  height?: number;
  className?: string;
  /** Load eagerly when the logo is above the fold (login page). */
  priority?: boolean;
};

// Files in public/brand/, copied from docs/brand/svg/. Ratios come from each SVG's viewBox.
const LOGOS: Record<
  LogoVariant,
  { files: Record<LogoBackground, string>; ratio: number; defaultHeight: number }
> = {
  horizontal: {
    files: {
      light: "mizan-logo-primary",
      dark: "mizan-logo-primary-on-dark",
      emerald: "mizan-logo-primary-on-emerald",
    },
    ratio: 423.12 / 120,
    defaultHeight: 32,
  },
  stacked: {
    // No emerald stacked file: the white version works on emerald too.
    files: {
      light: "mizan-logo-primary-stacked",
      dark: "mizan-logo-primary-stacked-white",
      emerald: "mizan-logo-primary-stacked-white",
    },
    ratio: 199.38 / 178.4,
    defaultHeight: 96,
  },
  icon: {
    // The tile has its own dark background, so one file fits every background.
    files: { light: "mizan-app-icon", dark: "mizan-app-icon", emerald: "mizan-app-icon" },
    ratio: 1,
    defaultHeight: 32,
  },
};

/** The official Mizan AI logo. Always use this component; never point an <img> at the files. */
export function Logo({
  variant = "horizontal",
  background = "light",
  height,
  className,
  priority,
}: LogoProps) {
  const { files, ratio, defaultHeight } = LOGOS[variant];
  const h = height ?? defaultHeight;

  return (
    <Image
      src={`/brand/${files[background]}.svg`}
      alt="Mizan AI"
      width={Math.round(h * ratio)}
      height={h}
      priority={priority}
      className={cn("shrink-0 select-none", className)}
    />
  );
}
