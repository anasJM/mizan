import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/** A filter without a menu of its own (a tag, a date from a link…): what it is, and a button to remove it. */
export function FilterChip({
  children,
  removeLabel,
  onRemove,
}: {
  children: ReactNode;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <Badge variant="secondary" className="h-auto max-w-full gap-1 pr-1 whitespace-normal">
      <bdi>{children}</bdi>
      <button type="button" className="touch-link rounded-sm p-0.5 hover:bg-muted-foreground/20" onClick={onRemove} aria-label={removeLabel}>
        <X className="size-3" aria-hidden="true" />
      </button>
    </Badge>
  );
}
