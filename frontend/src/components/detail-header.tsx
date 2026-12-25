import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { BidiText } from "@/components/bidi-text";

/** The top of a client's, a case's or a document's page: its title (the page's h1), facts and actions. */
export function DetailHeader({
  icon: Icon,
  reference,
  title,
  children,
  actions,
}: {
  icon: LucideIcon;
  /** "DOS-2026-0008", above the title. */
  reference?: string;
  title: string;
  /** Badges and links, under the title. */
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-1 basis-96 gap-4 max-sm:basis-full">
        <span
          className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-primary max-sm:hidden"
          aria-hidden="true"
        >
          <Icon className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-2">
          <div>
            {reference && <p className="text-sm font-medium text-muted-foreground">{reference}</p>}
            <h1 className="title-page wrap-anywhere">
              <BidiText>{title}</BidiText>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">{children}</div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}
