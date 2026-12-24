"use client";

import { useEffect, useRef } from "react";
import { RefreshCw } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { DashboardActivity } from "@/components/dashboard/dashboard-activity";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { DashboardKpis } from "@/components/dashboard/dashboard-kpis";
import { DASHBOARD_PERIODS, DEFAULT_PERIOD, PERIOD_TEXTS } from "@/components/dashboard/dashboard-periods";
import { DashboardToday } from "@/components/dashboard/dashboard-today";
import { useDashboard } from "@/components/dashboard/use-dashboard";
import { useQuickCreate } from "@/components/layout/quick-create";
import { PageHeader } from "@/components/page-header";
import { SegmentedControl } from "@/components/segmented-control";
import { StatCardSkeleton } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { firmDay, formatLongDay } from "@/lib/firm-time";
import { oneOf, useFilterParams } from "@/lib/use-filter-params";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";

const PERIOD_OPTIONS = DASHBOARD_PERIODS.map((value) => ({ value, label: PERIOD_TEXTS[value].label }));

/**
 * /tableau-de-bord: what needs attention today, then how the caseload is doing. Every figure is
 * about the cases the user can see. The period (?period=) drives the trends and the charts.
 */
export function DashboardView() {
  const { user } = useCurrentUser();
  const [params, setParams] = useFilterParams();
  const period = oneOf(params.get("period"), DASHBOARD_PERIODS) ?? DEFAULT_PERIOD;
  const { data, error, changing, refresh, retry } = useDashboard(period);

  // On a phone the figures would push the day's hearings off the screen.
  const isPhone = useMediaQuery("(max-width: 767px)");

  // An event added with the top bar's "Nouveau" may be one of today's.
  const { eventsVersion } = useQuickCreate();
  const shownVersion = useRef(eventsVersion);
  useEffect(() => {
    if (shownVersion.current === eventsVersion) return;
    shownVersion.current = eventsVersion;
    refresh();
  }, [eventsVersion, refresh]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={
          <>
            Bonjour, <BidiText>{firstName(user.name)}</BidiText>
          </>
        }
        description={
          <span className="inline-block first-letter:uppercase">{formatLongDay(firmDay(new Date().toISOString()))}</span>
        }
      >
        <SegmentedControl
          label="Période"
          options={PERIOD_OPTIONS}
          value={period}
          onChange={(value) => setParams({ period: value === DEFAULT_PERIOD ? null : value })}
        />
      </PageHeader>

      {error && (
        <div
          role="alert"
          className={cn(
            "flex flex-col items-center gap-3 rounded-lg border bg-card px-4 text-center",
            // Nothing on screen yet: the message takes the page's place.
            data ? "py-4" : "py-16",
          )}
        >
          <p className="text-sm font-medium">
            {error}
            {data && ` Les chiffres affichés sont ceux des ${PERIOD_TEXTS[data.period].label}.`}
          </p>
          <Button variant="outline" size="sm" onClick={retry}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Réessayer
          </Button>
        </div>
      )}

      {!data && !error && <DashboardSkeleton />}

      {data && (
        <div className={cn("flex flex-col gap-6 transition-opacity", changing && "opacity-60")} aria-busy={changing}>
          {/* Moved in the page, not with CSS: the keyboard and screen readers follow the same order. */}
          {!isPhone && <DashboardKpis data={data} />}
          <DashboardToday data={data} onChanged={refresh} />
          {isPhone && <DashboardKpis data={data} />}
          <DashboardCharts charts={data.charts} />
          <DashboardActivity data={data} />
        </div>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Chargement du tableau de bord">
      <div className="grid grid-cols-2 gap-3 max-md:hidden sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <StatCardSkeleton key={index} />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, card) => (
          <Card key={card}>
            <CardHeader>
              <Skeleton className="h-5 w-40" />
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {Array.from({ length: 3 }, (_, row) => (
                <Skeleton key={row} className="h-10 w-full" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

/** "Maître Salma Démo" → "Salma": accounts have one name field, so the title is dropped here. */
function firstName(name: string): string {
  const words = name.trim().split(/\s+/);
  const isTitle = /^(ma[iî]tre|me|m|mme|mlle|dr|pr)\.?$/i.test(words[0] ?? "");
  return (isTitle ? words[1] : words[0]) ?? name;
}
