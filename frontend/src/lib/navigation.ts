import {
  CalendarDays,
  Contact,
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
  /** Other words that find the page in the command palette. */
  keywords?: string;
};

// Each feature adds its page here.
export const NAV_ITEMS: NavItem[] = [
  { href: "/tableau-de-bord", label: "Tableau de bord", icon: LayoutDashboard, keywords: "accueil statistiques" },
  { href: "/clients", label: "Clients", icon: Contact },
  { href: "/dossiers", label: "Dossiers", icon: FolderOpen },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/calendrier", label: "Calendrier", icon: CalendarDays, keywords: "agenda audiences rendez-vous" },
  { href: "/assistant", label: "Assistant IA", icon: Sparkles, keywords: "recherche passages question réponse" },
  { href: "/utilisateurs", label: "Utilisateurs", icon: Users, roles: ["ADMIN"], keywords: "comptes équipe" },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(role));
}
