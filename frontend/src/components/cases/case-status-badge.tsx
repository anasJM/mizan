import { Badge } from "@/components/ui/badge";
import { CASE_STATUS_LABELS } from "@/lib/labels";
import type { CaseStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

// One accent colour: emerald for active work, amber when a hearing is awaited, grey when finished.
const STYLES: Record<CaseStatus, { variant: "outline" | "success" | "secondary"; className?: string }> = {
  OPEN: { variant: "outline" },
  IN_PROGRESS: { variant: "success" },
  AWAITING_HEARING: { variant: "outline", className: "border-transparent bg-warning/10 text-warning" },
  CLOSED: { variant: "secondary" },
  ARCHIVED: { variant: "secondary", className: "text-muted-foreground" },
};

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const style = STYLES[status];
  return (
    <Badge variant={style.variant} className={cn(style.className)}>
      {CASE_STATUS_LABELS[status]}
    </Badge>
  );
}
