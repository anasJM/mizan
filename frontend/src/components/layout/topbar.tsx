"use client";

import { usePathname } from "next/navigation";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationBell } from "@/components/layout/notification-bell";
import { pageTitle } from "@/lib/navigation";

/** Menu button (narrow screens), page title and notification bell. */
export function Topbar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-4 border-b bg-background/95 px-4 md:px-8 backdrop-blur">
      <div className="flex min-w-0 items-center gap-1">
        <MobileNav />
        <h1 className="truncate text-lg font-semibold">{pageTitle(pathname)}</h1>
      </div>
      <NotificationBell />
    </header>
  );
}
