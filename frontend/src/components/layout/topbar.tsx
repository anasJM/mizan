"use client";

import { usePathname } from "next/navigation";
import { pageTitle } from "@/lib/navigation";

/** Page title bar. The notification bell joins it on Day 9. */
export function Topbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center border-b bg-background/95 px-8 backdrop-blur">
      <h1 className="text-lg font-semibold">{pageTitle(pathname)}</h1>
    </header>
  );
}
