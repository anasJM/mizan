"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CalendarDays, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BidiText, isolate } from "@/components/bidi-text";
import { CaseLine, HeaderLink, RowTitle } from "@/components/dashboard/dashboard-rows";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import { firmDay, firmTime, formatLongDay } from "@/lib/firm-time";
import { DEADLINE_STATE_STYLES, deadlineState, dueLabel, formatDay } from "@/lib/format";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { CalendarDeadline, CalendarEvent, Dashboard } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What needs attention now: today's and tomorrow's agenda, and the late or close deadlines. */
export function DashboardToday({ data, onChanged }: { data: Dashboard; onChanged: () => void }) {
  return (
    <section aria-labelledby="dashboard-today" className="flex flex-col gap-3">
      <h3 id="dashboard-today" className="text-base font-semibold">
        Aujourd&apos;hui
      </h3>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <AgendaCard agenda={data.agenda} today={data.range.to} />
        <DeadlinesCard deadlines={data.deadlines} onChanged={onChanged} />
      </div>
    </section>
  );
}

function AgendaCard({ agenda: { items, hasMore, next }, today }: { agenda: Dashboard["agenda"]; today: string }) {
  // An event that began earlier and is still going on belongs to today.
  const groups = [
    { label: "Aujourd'hui", events: items.filter(({ start }) => firmDay(start) <= today) },
    { label: "Demain", events: items.filter(({ start }) => firmDay(start) > today) },
  ].filter(({ events }) => events.length > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Audiences et rendez-vous</CardTitle>
        <CardDescription>Aujourd&apos;hui et demain</CardDescription>
        <CardAction>
          <HeaderLink href={`/calendrier?date=${today}`}>Calendrier</HeaderLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {groups.length === 0 ? (
          <EmptyState
            icon={<CalendarDays />}
            title="Rien de prévu aujourd'hui ni demain"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href={`/calendrier?date=${next ? firmDay(next.start) : today}`}>
                  {next ? "Voir ce jour" : "Ouvrir le calendrier"}
                </Link>
              </Button>
            }
          >
            {next ? (
              <>
                Prochain événement : <BidiText className="font-medium text-foreground">{next.title}</BidiText>,{" "}
                {formatLongDay(firmDay(next.start))} à {firmTime(next.start)}.
              </>
            ) : (
              "Ajoutez une audience ou un rendez-vous avec « Nouveau »."
            )}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map(({ label, events }) => (
              <div key={label}>
                <p className="text-xs font-medium text-muted-foreground">{label}</p>
                <ul className="divide-y">
                  {events.map((event) => (
                    <EventRow key={event.id} event={event} today={today} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {hasMore && (
          <p className="pt-2 text-xs text-muted-foreground">Les {items.length} premiers. La suite est dans le calendrier.</p>
        )}
      </CardContent>
    </Card>
  );
}

function EventRow({ event, today }: { event: CalendarEvent; today: string }) {
  const day = firmDay(event.start);
  // Only for a hearing: a meeting about the case is held at the office.
  const court = event.type === "HEARING" ? event.case?.court : undefined;
  // The place typed in the event often names the court already.
  const place = [event.location?.includes(court ?? "") ? null : court, event.location]
    .flatMap((part) => (part ? [isolate(part)] : []))
    .join(" · ");
  return (
    <li>
      <Link
        href={`/calendrier?date=${day}`}
        className="-mx-2 flex items-start gap-3 rounded-md px-2 py-3 hover:bg-muted/50"
      >
        <span className="w-16 shrink-0 text-sm whitespace-nowrap font-semibold tabular-nums">
          {day < today ? "En cours" : firmTime(event.start)}
        </span>
        <div className="min-w-0 flex-1">
          <RowTitle>{event.title}</RowTitle>
          <CaseLine kase={event.case} />
          {place && (
            <p className="text-xs break-words text-muted-foreground">
              {place}
            </p>
          )}
        </div>
        <Badge variant={event.type === "HEARING" ? "default" : "success"}>{CALENDAR_TYPE_LABELS[event.type]}</Badge>
      </Link>
    </li>
  );
}

function DeadlinesCard({ deadlines, onChanged }: { deadlines: Dashboard["deadlines"]; onChanged: () => void }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  // Hidden at once; the refresh then brings the next ones and the new counts.
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const items = deadlines.items.filter(({ id }) => !doneIds.includes(id));
  const hidden = deadlines.total - deadlines.items.length;

  async function setDone(deadline: CalendarDeadline, done: boolean) {
    setBusyId(deadline.id);
    try {
      await api(`/cases/${deadline.case.id}/deadlines/${deadline.id}`, { method: "PATCH", body: { done } });
      setDoneIds((ids) => (done ? [...ids, deadline.id] : ids.filter((id) => id !== deadline.id)));
      toast.success(done ? "Échéance terminée" : "Échéance rouverte", {
        description: isolate(deadline.title),
        ...(done && { action: { label: "Annuler", onClick: () => void setDone(deadline, false) } }),
      });
      onChanged();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Échéances</CardTitle>
        <CardDescription>
          {deadlines.overdueCount > 0 ? (
            <>
              <span className="font-medium text-destructive">{deadlines.overdueCount} en retard</span>, puis les 7
              prochains jours
            </>
          ) : (
            "Dans les 7 prochains jours"
          )}
        </CardDescription>
        <CardAction>
          <HeaderLink href="/dossiers">Dossiers</HeaderLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 />}
            title="Aucune échéance à traiter"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/dossiers">Voir les dossiers</Link>
              </Button>
            }
          >
            Rien en retard, ni à faire dans les 7 prochains jours.
          </EmptyState>
        ) : (
          <ul className="divide-y">
            {items.map((deadline) => (
              <DeadlineRow
                key={deadline.id}
                deadline={deadline}
                busy={busyId === deadline.id}
                onDone={() => void setDone(deadline, true)}
              />
            ))}
          </ul>
        )}
        {hidden > 0 && (
          <p className="pt-2 text-xs text-muted-foreground">
            Les {deadlines.items.length} plus urgentes, sur {deadlines.total}.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function DeadlineRow({ deadline, busy, onDone }: { deadline: CalendarDeadline; busy: boolean; onDone: () => void }) {
  const state = deadlineState(deadline);
  const label = dueLabel(deadline, state);
  return (
    <li className="flex items-center gap-3 py-3" aria-busy={busy}>
      <div className="min-w-0 flex-1">
        <Link href={`/dossiers/${deadline.case.id}?tab=deadlines`} className="hover:underline">
          <RowTitle>{deadline.title}</RowTitle>
        </Link>
        <p className={cn("text-xs", DEADLINE_STATE_STYLES[state])}>
          {formatDay(deadline.dueDate)}
          {label && <span className="font-medium"> · {label}</span>}
        </p>
        <CaseLine kase={deadline.case} />
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={onDone}
        aria-label={`Marquer « ${deadline.title} » comme fait`}
      >
        {busy ? (
          <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
        ) : (
          <Check data-icon="inline-start" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">Marquer comme fait</span>
        <span className="sm:hidden">Fait</span>
      </Button>
    </li>
  );
}
