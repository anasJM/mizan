"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { BarChart3 } from "lucide-react";
import { ChartCard, type ChartTable } from "@/components/chart-card";
import type { BarDatum, StackDatum } from "@/components/dashboard/charts";
import { barsHeight, COLUMNS_HEIGHT } from "@/components/dashboard/chart-sizes";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CASE_STATUS_LABELS, CASE_STATUSES, CASE_TYPE_LABELS, CASE_TYPES } from "@/lib/labels";
import type { Dashboard } from "@/lib/types";

// The chart library is big: it loads on its own, after the urgent part of the page.
const loading = () => <Skeleton className="min-h-32 w-full" />;
const HorizontalBars = dynamic(() => import("@/components/dashboard/charts").then((module) => module.HorizontalBars), {
  ssr: false,
  loading,
});
const Columns = dynamic(() => import("@/components/dashboard/charts").then((module) => module.Columns), {
  ssr: false,
  loading,
});
const StackedWeeks = dynamic(() => import("@/components/dashboard/charts").then((module) => module.StackedWeeks), {
  ssr: false,
  loading,
});

/** Bars drawn on "Charge par avocat"; the table lists everyone. */
const MAX_LAWYERS = 10;

/** How the caseload is doing. A click on a bar opens the list it counts. */
export function DashboardCharts({ charts }: { charts: Dashboard["charts"] }) {
  return (
    <section aria-labelledby="dashboard-charts" className="flex flex-col gap-3">
      <h2 id="dashboard-charts" className="text-base font-semibold">
        Vue d&apos;ensemble
      </h2>
      {/* On a phone, one swipes from a chart to the next: stacked, they were half the page. */}
      <div className="gap-4 max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:scroll-px-4 max-md:overflow-x-auto max-md:px-4 max-md:pb-2 max-md:*:w-[88%] max-md:*:shrink-0 max-md:*:snap-start md:grid md:grid-cols-1 lg:grid-cols-2">
        <CasesByStatus counts={charts.casesByStatus} />
        <NewCases {...charts.newCases} />
        <DeadlineWeeks weeks={charts.deadlineWeeks} />
        <CasesByType counts={charts.casesByType} />
        {charts.lawyerWorkload && <LawyerWorkload lawyers={charts.lawyerWorkload} />}
      </div>
    </section>
  );
}

function CasesByStatus({ counts }: { counts: Dashboard["charts"]["casesByStatus"] }) {
  // In the order a case goes through them, zeros included.
  const data: BarDatum[] = CASE_STATUSES.map((status) => ({
    key: status,
    label: CASE_STATUS_LABELS[status],
    value: counts[status],
    href: `/dossiers?status=${status}`,
  }));
  return (
    <ChartCard
      height={barsHeight(data.length)}
      title="Dossiers par statut"
      subtitle="Situation actuelle, dossiers clôturés et archivés compris"
      summary={summarize("Dossiers par statut", data)}
      table={toTable("Statut", "Dossiers", data)}
      empty={isEmpty(data) && <NoData title="Aucun dossier">Les dossiers auxquels vous avez accès sont comptés ici.</NoData>}
    >
      <HorizontalBars data={data} valueName="Dossiers" />
    </ChartCard>
  );
}

function NewCases({ unit, buckets }: Dashboard["charts"]["newCases"]) {
  const monthly = unit === "MONTH";
  const data: BarDatum[] = buckets.map(({ from, to, count }) => ({
    key: from,
    label: monthly ? day(from, "MMMM yyyy") : weekLabel(from, to),
    axis: day(from, monthly ? "MMM" : "d MMM"),
    value: count,
    href: `/dossiers?status=ALL&openedFrom=${from}&openedTo=${to}`,
  }));
  const title = `Nouveaux dossiers par ${monthly ? "mois" : "semaine"}`;
  return (
    <ChartCard
      height={COLUMNS_HEIGHT}
      title={title}
      subtitle={`Sur les ${buckets.length} ${monthly ? "derniers mois" : "dernières semaines"}, ${monthly ? "mois" : "semaine"} en cours compris${monthly ? "" : "e"}`}
      summary={summarize(title, data)}
      table={toTable(monthly ? "Mois" : "Semaine", "Dossiers ouverts", data)}
      empty={isEmpty(data) && <NoData title="Aucun dossier ouvert">Aucun dossier n&apos;a été ouvert sur cette période.</NoData>}
    >
      <Columns data={data} valueName="Dossiers ouverts" />
    </ChartCard>
  );
}

function DeadlineWeeks({ weeks }: { weeks: Dashboard["charts"]["deadlineWeeks"] }) {
  const data: StackDatum[] = weeks.map(({ from, to, todo, done }, index) => ({
    key: from,
    label: weekLabel(from, to),
    axis: index === 0 ? "Cette sem." : day(from, "d MMM"),
    todo,
    done,
    href: `/calendrier?date=${from}&view=week`,
  }));
  return (
    <ChartCard
      height={COLUMNS_HEIGHT}
      title="Échéances à venir"
      subtitle={`Par semaine, sur ${weeks.length} semaines à partir de celle-ci`}
      summary={`Échéances à venir. ${data.map(({ label, todo, done }) => `${label} : ${todo} à faire, ${done} faites`).join(" ; ")}.`}
      table={{
        columns: ["Semaine", "À faire", "Faites"],
        rows: data.map(({ key, label, todo, done, href }) => ({ key, label, values: [todo, done], href })),
      }}
      empty={
        weeks.every(({ todo, done }) => todo + done === 0) && (
          <NoData title="Aucune échéance prévue" href="/calendrier" action="Ouvrir le calendrier">
            Rien dans les {weeks.length} prochaines semaines, dans les dossiers en cours.
          </NoData>
        )
      }
    >
      <StackedWeeks data={data} />
    </ChartCard>
  );
}

function CasesByType({ counts }: { counts: Dashboard["charts"]["casesByType"] }) {
  const data: BarDatum[] = CASE_TYPES.filter((type) => counts[type] > 0)
    .sort((a, b) => counts[b] - counts[a])
    .map((type) => ({ key: type, label: CASE_TYPE_LABELS[type], value: counts[type], href: `/dossiers?type=${type}` }));
  return (
    <ChartCard
      height={barsHeight(data.length)}
      title="Dossiers par type"
      subtitle="Dossiers en cours"
      summary={summarize("Dossiers en cours par type", data)}
      table={toTable("Type", "Dossiers en cours", data)}
      empty={isEmpty(data) && <NoData title="Aucun dossier en cours">Les dossiers en cours sont répartis ici par type.</NoData>}
    >
      <HorizontalBars data={data} valueName="Dossiers en cours" />
    </ChartCard>
  );
}

function LawyerWorkload({ lawyers }: { lawyers: NonNullable<Dashboard["charts"]["lawyerWorkload"]> }) {
  const data: BarDatum[] = lawyers.map(({ id, name, isActive, count }) => ({
    key: id,
    label: isActive ? name : `${name} (inactif)`,
    value: count,
    href: `/dossiers?lawyer=${id}`,
  }));
  const more = data.length - MAX_LAWYERS;
  return (
    <ChartCard
      height={barsHeight(Math.min(data.length, MAX_LAWYERS))}
      className="lg:col-span-2"
      title="Charge par avocat"
      subtitle={`Dossiers en cours. Un dossier confié à deux avocats compte pour chacun${more > 0 ? `. Les ${MAX_LAWYERS} premiers, les autres dans le tableau` : ""}`}
      summary={summarize("Dossiers en cours par avocat", data)}
      table={toTable("Avocat", "Dossiers en cours", data)}
      empty={isEmpty(data) && <NoData title="Aucun dossier en cours">La charge de chaque avocat s&apos;affiche ici.</NoData>}
    >
      <HorizontalBars data={data.slice(0, MAX_LAWYERS)} valueName="Dossiers en cours" />
    </ChartCard>
  );
}

function NoData({
  title,
  href = "/dossiers",
  action = "Voir les dossiers",
  children,
}: {
  title: string;
  href?: string;
  action?: string;
  children: ReactNode;
}) {
  return (
    <EmptyState
      icon={<BarChart3 />}
      title={title}
      action={
        <Button asChild variant="outline" size="sm">
          <Link href={href}>{action}</Link>
        </Button>
      }
    >
      {children}
    </EmptyState>
  );
}

const isEmpty = (data: BarDatum[]) => data.every(({ value }) => value === 0);

function summarize(title: string, data: BarDatum[]): string {
  return `${title}. ${data.map(({ label, value }) => `${label} : ${value}`).join(" ; ")}.`;
}

function toTable(name: string, valueName: string, data: BarDatum[]): ChartTable {
  return {
    columns: [name, valueName],
    rows: data.map(({ key, label, value, href }) => ({ key, label, values: [value], href })),
  };
}

function day(value: string, pattern: string): string {
  return format(parseISO(value), pattern, { locale: fr });
}

function weekLabel(from: string, to: string): string {
  return `Du ${day(from, "d MMM")} au ${day(to, "d MMM yyyy")}`;
}
