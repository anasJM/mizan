import type { ReactNode } from "react";
import Link from "next/link";

/** An Arabic title reads right to left but stays on the left, next to the rest of its row. */
export function RowTitle({ children }: { children: string }) {
  return (
    <p className="text-sm font-medium break-words">
      <bdi>{children}</bdi>
    </p>
  );
}

/** "DOS-2026-0008 · Titre", in one truncated line. */
export function CaseLine({ kase }: { kase: { reference: string; title: string } | null }) {
  if (!kase) return null;
  return (
    <p className="truncate text-xs text-muted-foreground">
      {kase.reference} · <bdi>{kase.title}</bdi>
    </p>
  );
}

export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm text-primary hover:underline">
      {children}
    </Link>
  );
}
