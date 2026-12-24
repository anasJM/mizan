import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Two or three views of the same page, one pressed at a time (period, month/week, assistant mode). */
export function SegmentedControl<Value extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: {
  /** Read by screen readers. */
  label: string;
  options: readonly { value: Value; label: string; icon?: LucideIcon }[];
  value: Value;
  onChange: (value: Value) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex rounded-lg border bg-card p-0.5", className)} role="group" aria-label={label}>
      {options.map(({ value: option, label: text, icon: Icon }) => (
        <Button
          key={option}
          type="button"
          size="sm"
          className="flex-1 sm:flex-none"
          variant={value === option ? "secondary" : "ghost"}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {Icon && <Icon data-icon="inline-start" aria-hidden="true" />}
          {text}
        </Button>
      ))}
    </div>
  );
}
