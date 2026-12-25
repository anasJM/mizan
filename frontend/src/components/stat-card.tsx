import Link from "next/link";
import { ArrowDown, ArrowUp, Minus, type LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type StatTrend = {
  /** The difference with the period compared to. */
  change: number;
  /** What it is compared to: "par rapport à la semaine dernière". */
  against: string;
  /** Set when one direction is bad news: more overdue deadlines, for example. */
  goodWhen?: "down";
};

type StatCardProps = {
  icon: LucideIcon;
  label: string;
  value: number;
  /** What the number covers: "en 30 jours", "dans 3 dossiers". */
  detail: string;
  trend: StatTrend;
  href: string;
  alert?: boolean;
};

/** One figure, what it covers and how it moves. The whole card opens the matching list. */
export function StatCard({ icon: Icon, label, value, detail, trend, href, alert }: StatCardProps) {
  return (
    <Link href={href} className="group rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <Card className="h-full transition-shadow group-hover:ring-primary/40">
        <CardContent className="flex h-full flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            {/* No room beside a label on two lines. */}
            <span
              className={cn(
                "-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-lg max-sm:hidden",
                alert ? "bg-destructive/10 text-destructive" : "bg-accent text-primary",
              )}
              aria-hidden="true"
            >
              <Icon className="size-5" />
            </span>
          </div>
          <p className={cn("font-display text-4xl font-extrabold tracking-tight", alert && "text-destructive")}>
            {value.toLocaleString("fr-FR")}
          </p>
          <p className="text-xs text-muted-foreground">{detail}</p>
          <Trend {...trend} />
        </CardContent>
      </Card>
    </Link>
  );
}

/** The arrow and the sign say the direction; the color only adds whether it is good news. */
function Trend({ change, against, goodWhen }: StatTrend) {
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : Minus;
  const tone = !goodWhen || change === 0 ? "text-foreground" : change < 0 ? "text-success" : "text-destructive";
  return (
    <p className="mt-auto pt-1 text-xs text-muted-foreground">
      <span className={cn("font-medium whitespace-nowrap", tone)}>
        <Icon className="mr-0.5 inline size-3 align-[-0.125em]" aria-hidden="true" />
        {change === 0 ? "Stable" : `${change > 0 ? "+" : "−"}${Math.abs(change).toLocaleString("fr-FR")}`}
      </span>{" "}
      {against}
    </p>
  );
}

export function StatCardSkeleton() {
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-10 w-14" />
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-full max-w-40" />
      </CardContent>
    </Card>
  );
}
