"use client";

import { useEffect } from "react";
import { DASHBOARD_PERIODS, DEFAULT_PERIOD } from "@/components/dashboard/dashboard-periods";
import { preloadDashboard } from "@/components/dashboard/use-dashboard";
import { oneOf } from "@/lib/use-filter-params";

/** In the shell, outside CurrentUserProvider: see `preloadDashboard`. Does nothing on another page. */
export function DashboardPreload() {
  useEffect(() => {
    if (window.location.pathname !== "/tableau-de-bord") return;
    const period = new URLSearchParams(window.location.search).get("period");
    preloadDashboard(oneOf(period, DASHBOARD_PERIODS) ?? DEFAULT_PERIOD);
  }, []);
  return null;
}
