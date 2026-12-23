import type { DashboardPeriod } from "@/lib/types";

export const DASHBOARD_PERIODS: DashboardPeriod[] = ["30d", "90d", "12m"];
export const DEFAULT_PERIOD: DashboardPeriod = "30d";

/** The period in the sentences of the dashboard. */
export const PERIOD_TEXTS: Record<
  DashboardPeriod,
  { label: string; during: string; previous: string; since: string }
> = {
  "30d": { label: "30 jours", during: "en 30 jours", previous: "aux 30 jours précédents", since: "depuis 30 jours" },
  "90d": { label: "90 jours", during: "en 90 jours", previous: "aux 90 jours précédents", since: "depuis 90 jours" },
  "12m": { label: "12 mois", during: "en 12 mois", previous: "aux 12 mois précédents", since: "depuis 12 mois" },
};
