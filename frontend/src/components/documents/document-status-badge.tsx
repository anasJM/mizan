import { Badge } from "@/components/ui/badge";
import { PROCESSING_STATUS_LABELS } from "@/lib/labels";
import type { ProcessingStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

// Emerald when the AI is done, amber while it works, red when it failed, neutral before.
const STYLES: Record<ProcessingStatus, { variant: "outline" | "success" | "destructive"; className?: string }> = {
  UPLOADED: { variant: "outline" },
  PROCESSING: { variant: "outline", className: "border-transparent bg-warning/10 text-warning" },
  READY: { variant: "success" },
  FAILED: { variant: "destructive" },
};

/** The document's AI processing status. */
export function DocumentStatusBadge({ status }: { status: ProcessingStatus }) {
  const style = STYLES[status];
  return (
    <Badge variant={style.variant} className={cn(style.className)}>
      {PROCESSING_STATUS_LABELS[status]}
    </Badge>
  );
}
