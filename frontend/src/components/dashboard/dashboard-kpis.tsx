import { addDays, format, parseISO, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarClock, FolderOpen, Landmark, Sparkles } from "lucide-react";
import { PERIOD_TEXTS } from "@/components/dashboard/dashboard-periods";
import { StatCard } from "@/components/stat-card";
import type { Dashboard } from "@/lib/types";

const plural = (count: number, one: string, many: string) => `${count.toLocaleString("fr-FR")} ${count > 1 ? many : one}`;

/** The four figures. Each card opens the list it counts. */
export function DashboardKpis({ data: { period, range, kpis } }: { data: Dashboard }) {
  const { activeCases, hearingsThisWeek, overdueDeadlines, analyzedDocuments } = kpis;
  const texts = PERIOD_TEXTS[period];
  // The backend's day (range.to), not the browser's: the week shown is the week counted.
  const monday = startOfWeek(parseISO(range.to), { weekStartsOn: 1 });

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <StatCard
        icon={FolderOpen}
        label="Dossiers actifs"
        value={activeCases.value}
        detail={`${plural(activeCases.opened, "ouvert", "ouverts")} ${texts.during}`}
        trend={{ change: activeCases.opened - activeCases.openedPrevious, against: `par rapport ${texts.previous}` }}
        href="/dossiers"
      />
      <StatCard
        icon={Landmark}
        label="Audiences cette semaine"
        value={hearingsThisWeek.value}
        detail={`Du ${shortDay(monday)} au ${shortDay(addDays(monday, 6))}`}
        trend={{
          change: hearingsThisWeek.value - hearingsThisWeek.previous,
          against: "par rapport à la semaine dernière",
        }}
        href={`/calendrier?date=${range.to}&view=week`}
      />
      <StatCard
        icon={CalendarClock}
        label="Échéances en retard"
        value={overdueDeadlines.value}
        detail={
          overdueDeadlines.value === 0
            ? "Rien en retard"
            : `Dans ${plural(overdueDeadlines.caseCount, "dossier", "dossiers")}`
        }
        trend={{
          change: overdueDeadlines.value - overdueDeadlines.previous,
          against: texts.since,
          goodWhen: "down",
        }}
        href="/dossiers?overdue=1"
        alert={overdueDeadlines.value > 0}
      />
      <StatCard
        icon={Sparkles}
        label="Documents traités par l'IA"
        value={analyzedDocuments.value}
        detail={texts.during.replace("en", "En")}
        trend={{
          change: analyzedDocuments.value - analyzedDocuments.previous,
          against: `par rapport ${texts.previous}`,
        }}
        href={`/documents?status=READY&analyzedFrom=${range.from}`}
      />
    </div>
  );
}

function shortDay(date: Date): string {
  return format(date, "d MMM", { locale: fr });
}
