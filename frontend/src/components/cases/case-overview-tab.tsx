import type { ReactNode } from "react";
import Link from "next/link";
import { CalendarClock, FileType2, Gavel, RefreshCw, Users, type LucideIcon } from "lucide-react";
import { ActivityTimeline } from "@/components/activity-timeline";
import { BidiText, isolate } from "@/components/bidi-text";
import type { OverviewState } from "@/components/cases/use-case-overview";
import { DocumentStatusBadge } from "@/components/documents/document-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { firmDay, firmTime } from "@/lib/firm-time";
import { DEADLINE_STATE_STYLES, deadlineState, formatDate, formatDay, relativeDay, todayDay } from "@/lib/format";
import { CALENDAR_TYPE_LABELS, CASE_TYPE_LABELS, DOCUMENT_CATEGORY_LABELS } from "@/lib/labels";
import type { Assignee, CalendarEvent, Case, CaseOverview } from "@/lib/types";
import { cn } from "@/lib/utils";

const DATES_SHOWN = 6;

type CaseTab = "documents" | "deadlines" | "events";

/** The "Aperçu" tab: dates to come, latest documents and activity; the case's details and team. */
export function CaseOverviewTab({
  kase,
  overview,
  onOpenTab,
  onRetry,
}: {
  kase: Case;
  overview: OverviewState;
  onOpenTab: (tab: CaseTab) => void;
  onRetry: () => void;
}) {
  /** The same loading and error states for the three cards that need the overview. */
  const withOverview = (show: (overview: CaseOverview) => ReactNode) => {
    if (overview.kind === "ready") return show(overview.overview);
    if (overview.kind === "loading") {
      return (
        <div className="flex flex-col gap-3" aria-busy="true">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
        <p>{overview.message}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  };

  const documentCount = overview.kind === "ready" ? overview.overview.counts.documents : 0;
  const info: { label: string; value?: string }[] = [
    { label: "Type", value: CASE_TYPE_LABELS[kase.type] },
    { label: "Juridiction", value: kase.court },
    { label: "Partie adverse", value: kase.opposingParty },
    {
      label: "Ouvert",
      value: `le ${formatDate(kase.createdAt)}${kase.createdBy ? ` par ${isolate(kase.createdBy.name)}` : ""}`,
    },
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle>Dates clés</CardTitle>
          </CardHeader>
          <CardContent>
            {withOverview(({ upcomingEvents }) => (
              <KeyDates kase={kase} events={upcomingEvents} onOpenTab={onOpenTab} />
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Documents récents</CardTitle>
            {documentCount > 0 && (
              <CardAction>
                <Button variant="ghost" size="sm" onClick={() => onOpenTab("documents")}>
                  Tout voir ({documentCount})
                </Button>
              </CardAction>
            )}
          </CardHeader>
          <CardContent>
            {withOverview(({ recentDocuments }) =>
              recentDocuments.length === 0 ? (
                <p className="text-muted-foreground">Aucun document dans ce dossier pour le moment.</p>
              ) : (
                <ul className="-my-1 divide-y">
                  {recentDocuments.map((document) => (
                    <li key={document.id} className="flex items-center gap-3 py-2.5">
                      <FileType2
                        className={cn("size-5 shrink-0", document.fileType === "PDF" ? "text-destructive/70" : "text-primary/70")}
                        aria-label={document.fileType}
                      />
                      <div className="min-w-0 flex-1">
                        <Link href={`/documents/${document.id}`} className="touch-link block font-medium hover:underline">
                          <BidiText truncate>{document.title}</BidiText>
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {document.category && `${DOCUMENT_CATEGORY_LABELS[document.category]} · `}
                          {formatDate(document.createdAt)}
                        </p>
                      </div>
                      <DocumentStatusBadge status={document.processingStatus} />
                    </li>
                  ))}
                </ul>
              ),
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Activité récente</CardTitle>
          </CardHeader>
          <CardContent>
            {withOverview(({ activity }) =>
              activity.length === 0 ? (
                <p className="text-muted-foreground">Aucune activité pour le moment.</p>
              ) : (
                <ActivityTimeline entries={activity} caseId={kase.id} />
              ),
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Informations</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-1">
              {info.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="text-sm break-words">
                    {item.value ? <BidiText>{item.value}</BidiText> : <span className="text-muted-foreground">—</span>}
                  </dd>
                </div>
              ))}
            </dl>
            {kase.description && (
              <div className="mt-4 border-t pt-4">
                <p className="text-xs text-muted-foreground">Description</p>
                <p className="text-sm break-words whitespace-pre-line" dir="auto">
                  {kase.description}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Équipe</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <TeamList title="Avocats" people={kase.assignedLawyers} />
            <TeamList title="Assistants" people={kase.assignedAssistants} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

type KeyDate = {
  id: string;
  tab: "events" | "deadlines";
  day: string;
  /** "09:30" for an event; a deadline is a whole day, listed before the day's events. */
  time: string;
  title: string;
  kind: string;
  icon: LucideIcon;
  /** Color of the "En retard de 3 jours" part. */
  tone: string;
};

/** Events to come and deadlines to do, in one list by date: the late deadlines come first. */
function KeyDates({
  kase,
  events,
  onOpenTab,
}: {
  kase: Case;
  events: CalendarEvent[];
  onOpenTab: (tab: "events" | "deadlines") => void;
}) {
  const todo = kase.deadlines.filter((deadline) => !deadline.done);
  const dates: KeyDate[] = [
    ...todo.map((deadline): KeyDate => ({
      id: deadline.id,
      tab: "deadlines",
      day: deadline.dueDate,
      time: "",
      title: deadline.title,
      kind: "Échéance",
      icon: CalendarClock,
      tone: DEADLINE_STATE_STYLES[deadlineState(deadline)],
    })),
    ...events.map((event): KeyDate => ({
      id: event.id,
      tab: "events",
      day: firmDay(event.start),
      time: firmTime(event.start),
      title: event.title,
      kind: CALENDAR_TYPE_LABELS[event.type],
      icon: event.type === "HEARING" ? Gavel : event.type === "MEETING" ? Users : CalendarClock,
      tone: "text-muted-foreground",
    })),
  ].sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));

  if (dates.length === 0) {
    return <p className="text-muted-foreground">Aucune audience, aucun rendez-vous ni aucune échéance à venir.</p>;
  }

  const today = todayDay();
  const hiddenCount = dates.length - DATES_SHOWN;
  return (
    <>
      <ul className="-my-1 divide-y">
        {dates.slice(0, DATES_SHOWN).map(({ id, tab, day, time, title, kind, icon: Icon, tone }) => (
          <li key={id}>
            <button
              type="button"
              className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-md px-2 py-2.5 text-left hover:bg-muted/50"
              onClick={() => onOpenTab(tab)}
            >
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium break-words">
                  <BidiText>{title}</BidiText>
                </span>
                <span className="block text-xs text-muted-foreground">
                  {kind} · {formatDay(day)}
                  {time && (
                    <>
                      {" "}
                      à <span className="tabular-nums">{time}</span>
                    </>
                  )}
                </span>
              </span>
              <span className={cn("shrink-0 pt-0.5 text-xs font-medium", tone)}>
                {tab === "events" && day < today ? "En cours" : relativeDay(day, today)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <Button variant="ghost" size="sm" className="mt-2 -ml-2" onClick={() => onOpenTab("deadlines")}>
          Voir toutes les échéances
        </Button>
      )}
    </>
  );
}

function TeamList({ title, people }: { title: string; people: Assignee[] }) {
  return (
    <div>
      <p className="mb-1.5 text-xs text-muted-foreground">{title}</p>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {people.map((person) => (
            <li key={person.id}>
              <BidiText>{person.name}</BidiText>
              {!person.isActive && <span className="text-muted-foreground"> (inactif)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
