"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { Logo } from "@/components/brand/logo";
import { UserMenu } from "@/components/layout/user-menu";
import { navItemsFor } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Fixed left sidebar: logo, navigation for the user's role, user menu. */
export function Sidebar() {
  const { user } = useCurrentUser();
  const pathname = usePathname();

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r bg-card">
      <div className="flex h-16 items-center px-5">
        <Link href="/tableau-de-bord" aria-label="Mizan AI, tableau de bord">
          <Logo variant="horizontal" />
        </Link>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-2" aria-label="Navigation principale">
        {navItemsFor(user.role).map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-accent text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t p-3">
        <UserMenu />
      </div>
    </aside>
  );
}
