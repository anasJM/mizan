"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { Logo } from "@/components/brand/logo";
import { UserMenu } from "@/components/layout/user-menu";
import { navItemsFor } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Fixed left sidebar, from 1024 px. Narrower screens get the same content in MobileNav's drawer. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-card lg:flex">
      <SidebarContent />
    </aside>
  );
}

/** Logo, navigation for the user's role, user menu. `onNavigate` runs when a link is clicked. */
export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useCurrentUser();
  const pathname = usePathname();

  return (
    <>
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link href="/tableau-de-bord" aria-label="Mizan AI, tableau de bord" onClick={onNavigate}>
          <Logo className="h-8 w-auto" />
        </Link>
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3 py-2" aria-label="Navigation principale">
        {navItemsFor(user.role).map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-accent font-semibold text-accent-foreground before:absolute before:inset-y-2 before:-left-3 before:w-1 before:rounded-r-full before:bg-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className={cn("size-5", active && "text-primary")} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t p-3">
        <UserMenu />
      </div>
    </>
  );
}
