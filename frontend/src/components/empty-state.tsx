import type { ReactNode } from "react";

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
      <span className="mb-1 text-muted-foreground [&>svg]:size-6" aria-hidden="true">
        {icon}
      </span>
      <p className="text-sm font-medium">{title}</p>
      {children && <p className="text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
