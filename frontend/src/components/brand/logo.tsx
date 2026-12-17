import Image from "next/image";
import { cn } from "@/lib/utils";

type LogoVariant = "horizontal" | "stacked" | "symbol";
type LogoTheme = "light" | "dark";

type LogoProps = {
  variant?: LogoVariant;
  /** "dark" = the logo sits on a dark background, so the white version is used. */
  theme?: LogoTheme;
  /** Set the height with a Tailwind class (e.g. "h-10"); the width follows. */
  className?: string;
  /** Load eagerly when the logo is above the fold (login page). */
  priority?: boolean;
};

// Intrinsic sizes come from each SVG's viewBox (files in public/brand/, copied from docs/brand/svg/).
const LOGOS: Record<LogoVariant, { file: string; width: number; height: number; defaultClass: string }> = {
  horizontal: { file: "mizan-logo-horizontal", width: 313, height: 82, defaultClass: "h-8" },
  stacked: { file: "mizan-logo-stacked", width: 136, height: 131, defaultClass: "h-24" },
  symbol: { file: "mizan-symbol", width: 78, height: 82, defaultClass: "h-8" },
};

/** The official Mizan AI logo. Always use this component; never point an <img> at the files. */
export function Logo({ variant = "horizontal", theme = "light", className, priority }: LogoProps) {
  const { file, width, height, defaultClass } = LOGOS[variant];
  const src = `/brand/${file}${theme === "dark" ? "-white" : ""}.svg`;

  return (
    <Image
      src={src}
      alt="Mizan AI"
      width={width}
      height={height}
      priority={priority}
      className={cn(defaultClass, "w-auto select-none", className)}
    />
  );
}
