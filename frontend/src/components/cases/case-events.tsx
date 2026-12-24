"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Plus, RefreshCw } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { eventPlaces, toCalendarItems, type CalendarItem } from "@/components/calendar/calendar-items";
import { EventDetailsDialog } from "@/components/calendar/event-details-dialog";
import { newDraft, type EventDraft } from "@/components/calendar/event-draft";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { firmDay, firmTime, formatLongDay } from "@/lib/firm-time";
import { relativeDay } from "@/lib/format";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { CalendarEvent, Case } from "@/lib/types";
import { cn } from "@/lib/utils";

type EventsState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; events: CalendarEvent[] };

/**
 * The "Agenda" tab: the case's hearings, meetings and reminders, the next ones first, then the past
 * ones. A click opens the same details as in the calendar. `version` changes when an event was added
 * elsewhere (header of the case, top bar); `onChanged` must change it.
 */
export function CaseEvents({ kase, version, onChanged }: { kase: Case; version: string; onChanged: () => void }) {
  const canManage = kase.permissions.manageEvents && kase.status !== "ARCHIVED";
  const [state, setState] = useState<EventsState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [opened, setOpened] = useState<CalendarItem | null>(null);
  const [form, setForm] = useState<{ open: boolean; event: CalendarEvent | null; draft: EventDraft }>(() => ({
    open: false,
    event: null,
    draft: newDraft(),
  }));

  // Again when the status changes: archiving the case makes its events read-only.
  useEffect(() => {
    const controller = new AbortController();
    api<CalendarEvent[]>(`/cases/${kase.id}/events`, { signal: controller.signal })
      .then((events) => setState({ kind: "ready", events }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ kind: "error", message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      });
    return () => controller.abort();
  }, [kase.id, kase.status, reloadKey, version]);

  const openForm = (event: CalendarEvent | null) =>
    setForm({
      open: true,
      event,
      draft: { ...newDraft(), case: { id: kase.id, reference: kase.reference, title: kase.title } },
    });

  const today = firmDay(new Date().toISOString());
  const events = state.kind === "ready" ? state.events : [];
  const isOver = (event: CalendarEvent) => firmDay(event.end ?? event.start) < today;
  // The API sends the latest first: turned around for what's coming, so the next one is on top.
  const upcoming = events.filter((event) => !isOver(event)).reverse();
  const past = events.filter(isOver);

  function row(event: CalendarEvent) {
    const day = firmDay(event.start);
    return (
      <li key={event.id}>
        <button
          type="button"
          onClick={() => setOpened(toCalendarItems({ events: [event], deadlines: [] })[0])}
          className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-4 rounded-md px-2 py-3 text-left hover:bg-muted/50"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium break-words">
              <BidiText>{event.title}</BidiText>
            </span>
            <span className="block text-xs text-muted-foreground">
              <span className="inline-block first-letter:uppercase">{formatLongDay(day)}</span> à{" "}
              <span className="tabular-nums">{firmTime(event.start)}</span>
              {!isOver(event) && (
                <span className="font-medium text-foreground">
                  {" "}
                  · {day < today ? "En cours" : relativeDay(day, today)}
                </span>
              )}
            </span>
            {eventPlaces(event).map((place) => (
              <span key={place} className="block text-xs break-words text-muted-foreground">
                <BidiText>{place}</BidiText>
              </span>
            ))}
          </span>
          <Badge variant={event.type === "HEARING" ? "default" : event.type === "MEETING" ? "success" : "outline"}>
            {CALENDAR_TYPE_LABELS[event.type]}
          </Badge>
        </button>
      </li>
    );
  }

  return (
    <Card>
      <CardHeader className={cn(!canManage && events.length === 0 && "hidden")}>
        {events.length > 0 && <CardTitle>À venir ({upcoming.length})</CardTitle>}
        {canManage && (
          <CardAction>
            <Button size="sm" onClick={() => openForm(null)}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Ajouter un événement
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {state.kind === "loading" && (
          <div className="flex flex-col gap-3" aria-busy="true" aria-label="Chargement de l'agenda">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        )}
        {state.kind === "error" && (
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="font-medium">{state.message}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setState({ kind: "loading" });
                setReloadKey((key) => key + 1);
              }}
            >
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Réessayer
            </Button>
          </div>
        )}
        {state.kind === "ready" && events.length === 0 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <CalendarDays className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">Aucun événement</p>
            <p className="text-sm text-muted-foreground">
              {canManage
                ? "Ajoutez une audience ou un rendez-vous, ici ou depuis les dates trouvées dans un document."
                : "Aucune audience ni aucun rendez-vous pour ce dossier."}
            </p>
          </div>
        )}
        {events.length > 0 && (
          <div className="flex flex-col gap-4">
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Rien à venir.</p>
            ) : (
              <ul className="divide-y">{upcoming.map(row)}</ul>
            )}
            {past.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">Passés ({past.length})</p>
                <ul className="divide-y">{past.map(row)}</ul>
              </div>
            )}
          </div>
        )}
      </CardContent>

      <EventDetailsDialog
        item={opened}
        onClose={() => setOpened(null)}
        onEdit={(event) => {
          setOpened(null);
          openForm(event);
        }}
        onDeleted={() => {
          setOpened(null);
          onChanged();
        }}
      />
      <EventFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
        event={form.event}
        draft={form.draft}
        onSaved={onChanged}
      />
    </Card>
  );
}
