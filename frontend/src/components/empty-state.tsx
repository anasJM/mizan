import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Nothing to show: what is missing, a sentence, and what to do about it. */
export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1 px-2 py-8 text-center">
      <IconDisc className="mb-2">{icon}</IconDisc>
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** The icon of an empty or introductory screen, on the brand's light emerald. */
export function IconDisc({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-primary [&>svg]:size-6",
        className,
      )}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}
