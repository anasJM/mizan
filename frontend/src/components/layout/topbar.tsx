"use client";

import { usePathname } from "next/navigation";
import { NotificationBell } from "@/components/layout/notification-bell";
import { pageTitle } from "@/lib/navigation";

/** Page title and notification bell. */
export function Topbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b bg-background/95 px-8 backdrop-blur">
      <h1 className="text-lg font-semibold">{pageTitle(pathname)}</h1>
      <NotificationBell />
    </header>
  );
}
