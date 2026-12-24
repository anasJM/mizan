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

/** "DOS-2026-0008 · Titre", on as many lines as it needs: a name cut short names nothing. */
export function CaseLine({ kase }: { kase: { reference: string; title: string } | null }) {
  if (!kase) return null;
  return (
    <p className="text-xs break-words text-muted-foreground">
      <CaseName kase={kase} />
    </p>
  );
}

export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="touch-link text-sm text-primary hover:underline">
      {children}
    </Link>
  );
}
