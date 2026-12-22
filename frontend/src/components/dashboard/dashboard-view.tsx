"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { CalendarDays, CalendarCheck2, FileText, RefreshCw } from "lucide-react";
import { DashboardStatsSection } from "@/components/dashboard/dashboard-stats";
import { DocumentStatusBadge } from "@/components/documents/document-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { firmDay, firmTime, formatLongDay } from "@/lib/firm-time";
import { DEADLINE_STATE_STYLES, deadlineState, dueLabel, formatDay, formatRelative, relativeDay } from "@/lib/format";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { CalendarDeadline, CalendarEvent, Dashboard, DocumentListItem } from "@/lib/types";
import { cn } from "@/lib/utils";

const POLL_INTERVAL_MS = 5_000;
/** 36 × 5 s = 3 minutes of visible polling. */
const POLL_MAX_TRIES = 36;

type DashboardState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: Dashboard };

/**
 * /tableau-de-bord: the next hearings and meetings, the deadlines to do and the latest documents of
 * the user's cases. The firm's figures show only when the backend sends them (admins).
 */
export function DashboardView() {
  const [state, setState] = useState<DashboardState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Dashboard>("/dashboard", { signal: controller.signal })
      .then((data) => setState({ kind: "ready", data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ kind: "error", message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      });
    return () => controller.abort();
  }, [retryKey]);

  const analysing =
    state.kind === "ready" &&
    state.data.recentDocuments.some(
      ({ processingStatus }) => processingStatus === "UPLOADED" || processingStatus === "PROCESSING",
    );

  /**
   * While a listed document is being analysed, reload every 5 s, quietly (an error keeps what is
   * shown). Paused while the tab is hidden; stops after ~3 minutes. Same pattern as DocumentsView.
   */
  useEffect(() => {
    if (!analysing) return;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();

    async function poll() {
      if (!window.document.hidden) {
        if (tries >= POLL_MAX_TRIES) return;
        tries += 1;
        try {
          const data = await api<Dashboard>("/dashboard", { signal: controller.signal });
          if (!controller.signal.aborted) setState({ kind: "ready", data });
        } catch {
          // Keep what is on screen; try again at the next interval.
        }
      }
      if (!controller.signal.aborted) timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    }

    timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [analysing]);

  if (state.kind === "loading") {
    return (
      <div className="grid gap-6 lg:grid-cols-2" aria-busy="true" aria-label="Chargement du tableau de bord">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
        <Skeleton className="h-60 lg:col-span-2" />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border bg-card py-16 text-center">
        <p className="font-medium">{state.message}</p>
        <Button variant="outline" size="sm" onClick={() => setRetryKey((key) => key + 1)}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  const { events, deadlines, recentDocuments, stats } = state.data;
  const hidden = deadlines.total - deadlines.items.length;

  return (
    <div className="flex flex-col gap-6">
      {stats && <DashboardStatsSection stats={stats} overdueCount={deadlines.overdueCount} />}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Prochaines audiences et rendez-vous</CardTitle>
            <CardAction>
              <HeaderLink href="/calendrier">Calendrier</HeaderLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <Empty icon={<CalendarDays />} title="Rien de prévu">
                Les audiences et rendez-vous à venir s&apos;affichent ici.
              </Empty>
            ) : (
              <ul className="divide-y">
                {events.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Échéances</CardTitle>
            <CardDescription>
              {deadlines.overdueCount > 0 ? (
                <span className="font-medium text-destructive">{deadlines.overdueCount} en retard</span>
              ) : (
                "Dans les 30 prochains jours"
              )}
            </CardDescription>
            <CardAction>
              <HeaderLink href="/dossiers">Dossiers</HeaderLink>
            </CardAction>
          </CardHeader>
          <CardContent>
            {deadlines.items.length === 0 ? (
              <Empty icon={<CalendarCheck2 />} title="Aucune échéance à traiter">
                Rien en retard, ni à faire dans les 30 prochains jours.
              </Empty>
            ) : (
              <ul className="divide-y">
                {deadlines.items.map((deadline) => (
                  <DeadlineRow key={deadline.id} deadline={deadline} />
                ))}
              </ul>
            )}
            {hidden > 0 && (
              <p className="pt-2 text-xs text-muted-foreground">
                {deadlines.items.length} échéances affichées sur {deadlines.total}.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Documents récents</CardTitle>
          <CardAction>
            <HeaderLink href="/documents">Tous les documents</HeaderLink>
          </CardAction>
        </CardHeader>
        <CardContent>
          {recentDocuments.length === 0 ? (
            <Empty icon={<FileText />} title="Aucun document">
              Les derniers documents ajoutés à vos dossiers s&apos;affichent ici.
            </Empty>
          ) : (
            <ul className="divide-y">
              {recentDocuments.map((document) => (
                <DocumentRow key={document.id} document={document} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const ROW = "-mx-2 flex items-start gap-4 rounded-md px-2 py-3 hover:bg-muted/50";

function EventRow({ event }: { event: CalendarEvent }) {
  const day = firmDay(event.start);
  const today = firmDay(new Date().toISOString());
  return (
    <li>
      <Link href={`/calendrier?date=${day}`} className={ROW}>
        <div className="min-w-0 flex-1">
          <RowTitle>{event.title}</RowTitle>
          <p className="text-xs text-muted-foreground">
            <span className="inline-block first-letter:uppercase">{formatLongDay(day)}</span> à{" "}
            <span className="tabular-nums">{firmTime(event.start)}</span>
            {/* Started on an earlier day and still going on: "En cours". */}
            <span className="font-medium text-foreground"> · {day < today ? "En cours" : relativeDay(day, today)}</span>
          </p>
          {event.location && (
            <p className="text-xs break-words text-muted-foreground">
              <bdi>{event.location}</bdi>
            </p>
          )}
          <CaseLine kase={event.case} />
        </div>
        <Badge variant={event.type === "HEARING" ? "default" : "success"}>{CALENDAR_TYPE_LABELS[event.type]}</Badge>
      </Link>
    </li>
  );
}

function DeadlineRow({ deadline }: { deadline: CalendarDeadline }) {
  const state = deadlineState(deadline);
  const label = dueLabel(deadline, state);
  return (
    <li>
      <Link href={`/dossiers/${deadline.case.id}?tab=deadlines`} className={ROW}>
        <div className="min-w-0 flex-1">
          <RowTitle>{deadline.title}</RowTitle>
          <p className={cn("text-xs", DEADLINE_STATE_STYLES[state])}>
            {formatDay(deadline.dueDate)}
            {label && <span className="font-medium"> · {label}</span>}
          </p>
          <CaseLine kase={deadline.case} />
        </div>
      </Link>
    </li>
  );
}

function DocumentRow({ document }: { document: DocumentListItem }) {
  return (
    <li>
      <Link href={`/documents/${document.id}`} className={ROW}>
        <div className="min-w-0 flex-1">
          <RowTitle>{document.title}</RowTitle>
          <CaseLine kase={document.case} extra={`ajouté ${formatRelative(document.createdAt)}`} />
        </div>
        <DocumentStatusBadge status={document.processingStatus} />
      </Link>
    </li>
  );
}

/** An Arabic title reads right to left but stays on the left, next to the rest of its row. */
function RowTitle({ children }: { children: string }) {
  return (
    <p className="text-sm font-medium break-words">
      <bdi>{children}</bdi>
    </p>
  );
}

/** "DOS-2026-0008 · Titre · extra", in one truncated line. */
function CaseLine({ kase, extra }: { kase: { reference: string; title: string } | null; extra?: string }) {
  if (!kase && !extra) return null;
  return (
    <p className="truncate text-xs text-muted-foreground">
      {kase && (
        <>
          {kase.reference} · <bdi>{kase.title}</bdi>
        </>
      )}
      {kase && extra && " · "}
      {extra && <bdi>{extra}</bdi>}
    </p>
  );
}

function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm text-primary hover:underline">
      {children}
    </Link>
  );
}

function Empty({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1 py-8 text-center">
      <span className="mb-1 text-muted-foreground [&>svg]:size-6" aria-hidden="true">
        {icon}
      </span>
      <p className="text-sm font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
