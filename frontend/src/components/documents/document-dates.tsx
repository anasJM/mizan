"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CalendarPlus } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import type { EventDraft } from "@/components/calendar/event-draft";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { DeadlineFormDialog, type DeadlineDraft } from "@/components/cases/deadline-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { firmDay } from "@/lib/firm-time";
import { formatDay } from "@/lib/format";
import { EVENT_TYPE_LABELS } from "@/lib/labels";
import type { CalendarEvent, Case, DocumentView, ExtractedDate, SuggestedEventType } from "@/lib/types";

/** The default reminder of an event created from a document: 1 day before. */
const REMINDER_MINUTES = 1440;

/** What each kind of date can become. A REMINDER ("Date utile") is only information. */
const ACTIONS: Record<SuggestedEventType, string | null> = {
  HEARING: "Créer l'audience",
  MEETING: "Créer le rendez-vous",
  DEADLINE: "Ajouter l'échéance",
  REMINDER: null,
};

/** "HEARING 2027-01-21": the same kind of thing, on the same day. */
const planKey = (type: string, day: string) => `${type} ${day}`;

type DocumentDatesProps = {
  document: DocumentView;
  dates: ExtractedDate[];
  /** The document's case is archived: dates only, no buttons. */
  archived: boolean;
};

/**
 * "Dates importantes" of the AI analysis. From today on, a date can become an event or a deadline
 * of the case, through a pre-filled form: the user checks it first. Several documents announce the
 * same hearing, so a day where the case already has one shows "Déjà au calendrier" instead.
 */
export function DocumentDates({ document, dates, archived }: DocumentDatesProps) {
  const kase = document.case;
  const today = firmDay(new Date().toISOString());
  const canAdd = document.permissions.edit && !archived && kase !== null;
  const canBecome = (item: ExtractedDate) =>
    canAdd && item.date >= today && ACTIONS[item.suggestedEventType] !== null;
  // Only asked for when at least one date has a button.
  const caseId = dates.some(canBecome) ? kase?.id : undefined;

  /** What the case already has; null while loading. */
  const [planned, setPlanned] = useState<Set<string> | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Kept in state, not built on render: the forms fill themselves again when their draft changes.
  const [eventForm, setEventForm] = useState<{ open: boolean; draft: EventDraft } | null>(null);
  const [deadlineForm, setDeadlineForm] = useState<{ open: boolean; draft: DeadlineDraft } | null>(null);

  useEffect(() => {
    if (!caseId) return;
    const controller = new AbortController();
    Promise.all([
      api<CalendarEvent[]>(`/cases/${caseId}/events`, { signal: controller.signal }),
      api<Case>(`/cases/${caseId}`, { signal: controller.signal }),
    ])
      .then(([events, found]) =>
        setPlanned(
          new Set([
            ...events.map((event) => planKey(event.type, firmDay(event.start))),
            ...found.deadlines.map((deadline) => planKey("DEADLINE", deadline.dueDate)),
          ]),
        ),
      )
      .catch(() => {
        // Show the buttons anyway: the server still refuses a second hearing on the same day.
        if (!controller.signal.aborted) setPlanned((current) => current ?? new Set());
      });
    return () => controller.abort();
  }, [caseId, reloadKey]);

  function openForm(item: ExtractedDate) {
    if (!kase) return;
    const type = item.suggestedEventType;
    if (type === "DEADLINE") {
      setDeadlineForm({
        open: true,
        draft: { title: item.label, dueDate: item.date, documentTitle: document.title },
      });
    } else {
      setEventForm({
        open: true,
        draft: {
          day: item.date,
          startTime: item.time ?? "",
          endTime: "",
          case: { id: kase.id, reference: kase.reference, title: kase.title },
          type,
          title: item.label,
          reminderMinutesBefore: REMINDER_MINUTES,
          sourceDocument: { id: document.id, title: document.title },
        },
      });
    }
  }

  /** On close, saved or not: after "déjà une audience ce jour-là", the list has to catch up. */
  const reload = () => setReloadKey((key) => key + 1);

  function action(item: ExtractedDate) {
    const type = item.suggestedEventType;
    const label = ACTIONS[type];
    if (!kase || !label || !canBecome(item)) return null;
    if (!planned) return <Skeleton className="h-7 w-36" />;
    if (planned.has(planKey(type, item.date))) {
      const deadline = type === "DEADLINE";
      return (
        <Link
          href={deadline ? `/dossiers/${kase.id}?tab=deadlines` : `/calendrier?date=${item.date}`}
          className="touch-link flex items-center gap-1.5 self-start text-xs font-medium text-primary hover:underline"
        >
          <CalendarCheck2 className="size-3.5" aria-hidden="true" />
          {deadline ? "Déjà dans les échéances" : "Déjà au calendrier"}
        </Link>
      );
    }
    return (
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => openForm(item)}
        aria-label={`${label} du ${formatDay(item.date)}`}
      >
        <CalendarPlus data-icon="inline-start" aria-hidden="true" />
        {label}
      </Button>
    );
  }

  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="text-xs font-semibold text-muted-foreground">Dates importantes</h2>
      {dates.length === 0 ? (
        <p className="text-muted-foreground">Aucune date importante détectée.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {dates.map((item, index) => (
            <li key={`${item.date}-${index}`} className="flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <Badge variant={item.suggestedEventType === "HEARING" ? "default" : "outline"}>
                  {EVENT_TYPE_LABELS[item.suggestedEventType]}
                </Badge>
                <span className="font-medium">
                  {formatDay(item.date)}
                  {item.time && ` à ${item.time}`}
                </span>
              </span>
              <span className="text-muted-foreground">
                <BidiText>{item.label}</BidiText>
              </span>
              {action(item)}
            </li>
          ))}
        </ul>
      )}

      {eventForm && (
        <EventFormDialog
          open={eventForm.open}
          onOpenChange={(open) => {
            setEventForm({ ...eventForm, open });
            if (!open) reload();
          }}
          event={null}
          draft={eventForm.draft}
        />
      )}
      {deadlineForm && kase && (
        <DeadlineFormDialog
          open={deadlineForm.open}
          onOpenChange={(open) => {
            setDeadlineForm({ ...deadlineForm, open });
            if (!open) reload();
          }}
          kase={kase}
          deadline={null}
          draft={deadlineForm.draft}
        />
      )}
    </section>
  );
}
