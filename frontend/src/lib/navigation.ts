import {
  CalendarDays,
  Contact,
  FileSearch,
  FileText,
  FolderOpen,
  LayoutDashboard,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/types";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Only these roles see the link (all roles when omitted). */
  roles?: Role[];
};

// Each feature adds its page here.
export const NAV_ITEMS: NavItem[] = [
  { href: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/clients", label: "Clients", icon: Contact },
  { href: "/dossiers", label: "Dossiers", icon: FolderOpen },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/calendrier", label: "Calendrier", icon: CalendarDays },
  { href: "/recherche", label: "Recherche", icon: FileSearch },
  { href: "/assistant", label: "Assistant IA", icon: Sparkles },
  { href: "/utilisateurs", label: "Utilisateurs", icon: Users, roles: ["ADMIN"] },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}

/** Title shown in the top bar for the current path. */
export function pageTitle(pathname: string): string {
  const item = NAV_ITEMS.find(
    (nav) => pathname === nav.href || pathname.startsWith(`${nav.href}/`),
  );
  return item?.label ?? "Mizan AI";
}
