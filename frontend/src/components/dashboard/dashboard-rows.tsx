import type { ReactNode } from "react";
import Link from "next/link";
import { BidiText, CaseName } from "@/components/bidi-text";

/** An Arabic title reads right to left but stays on the left, next to the rest of its row. */
export function RowTitle({ children }: { children: string }) {
  return (
    <p className="text-sm font-medium break-words">
      <BidiText>{children}</BidiText>
    </p>
  );
}

/** "DOS-2026-0008 · Titre", in one truncated line. */
export function CaseLine({ kase }: { kase: { reference: string; title: string } | null }) {
  if (!kase) return null;
  return (
    <div className="text-xs text-muted-foreground">
      <CaseName truncate kase={kase} />
    </div>
  );
}

export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm text-primary hover:underline">
      {children}
    </Link>
  );
}
