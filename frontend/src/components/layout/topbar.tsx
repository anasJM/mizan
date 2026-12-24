"use client";

import { Search } from "lucide-react";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationBell } from "@/components/layout/notification-bell";
import { QuickCreateMenu, useQuickCreate } from "@/components/layout/quick-create";

/** On every page: menu button (narrow screens), search, "Nouveau" and notifications. */
export function Topbar() {
  const { openPalette } = useQuickCreate();

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur md:px-8">
      <MobileNav />
      <button
        type="button"
        onClick={openPalette}
        aria-label="Rechercher ou aller à"
        aria-keyshortcuts="Control+K Meta+K"
        className="flex h-9 pointer-coarse:h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 sm:max-w-md"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate sm:hidden">Rechercher…</span>
        <span className="hidden truncate sm:block">Client, dossier, document, page…</span>
        <kbd className="ml-auto hidden shrink-0 rounded border bg-muted px-1.5 font-sans text-xs md:block">
          {isMac() ? "⌘ K" : "Ctrl K"}
        </kbd>
      </button>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <QuickCreateMenu />
        <NotificationBell />
      </div>
    </header>
  );
}

/** The top bar is only drawn in the browser, once the user is loaded: no server version to match. */
function isMac(): boolean {
  return typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.userAgent);
}
