import type { HTMLAttributes, SVGProps } from "react";

/**
 * The pivot: the small triangle under the M of the logo, the point where the scale balances.
 * It is the brand's signature shape. Always pointing up, always emerald.
 *
 * <Pivot className="h-1.5 w-auto text-brand-accent" />   list bullet, marker
 * <PivotDivider />                                        separator between two parts of a page
 * <PivotLoader label="Analyse du document…" />            discreet loading state during AI analysis
 *
 * Never use it larger than the logo next to it, or in place of the logo.
 */

export function Pivot(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 26.6 15.4" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M13.3 0L26.6 15.4L0 15.4Z" />
    </svg>
  );
}

export function PivotDivider({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div role="separator" className={`flex items-center gap-3 ${className}`} {...props}>
      <span className="h-px flex-1 bg-border" />
      <Pivot className="h-1.5 w-auto text-brand-accent" />
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

type PivotLoaderProps = HTMLAttributes<HTMLDivElement> & {
  /** Read by screen readers, and shown next to the pivots when showLabel is true. */
  label?: string;
  showLabel?: boolean;
};

export function PivotLoader({
  label = "Chargement…",
  showLabel = false,
  className = "",
  ...props
}: PivotLoaderProps) {
  return (
    <div role="status" className={`inline-flex items-center gap-2 ${className}`} {...props}>
      <span className="inline-flex items-end gap-1" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <Pivot
            key={i}
            className="h-2 w-auto animate-pivot text-brand-accent motion-reduce:animate-none"
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </span>
      <span className={showLabel ? "text-sm text-muted-foreground" : "sr-only"}>{label}</span>
    </div>
  );
}
