"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  addDays,
  addHours,
  addMonths,
  addWeeks,
  differenceInHours,
  endOfMonth,
  endOfWeek,
  format,
  getDay,
  parse,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { fr } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Loader2, Plus, RefreshCw } from "lucide-react";
import {
  Calendar,
  dateFnsLocalizer,
  type Components,
  type EventProps,
  type Formats,
  type SlotInfo,
} from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import { isolate } from "@/components/bidi-text";
import "@/components/calendar/calendar.css";
import { CalendarList } from "@/components/calendar/calendar-list";
import { itemClass, itemTime, toCalendarItems, type CalendarItem } from "@/components/calendar/calendar-items";
import { EventDetailsDialog } from "@/components/calendar/event-details-dialog";
import { newDraft, toDraft, type EventDraft } from "@/components/calendar/event-draft";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { firmInstant, gridNow, toGridDate } from "@/lib/firm-time";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { CalendarData, CalendarEvent } from "@/lib/types";
import { dayParam } from "@/lib/use-filter-params";
import { useMediaQuery } from "@/lib/use-media-query";

type CalendarMode = "month" | "week";

const WEEK = { weekStartsOn: 1 } as const; // Monday
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, WEEK),
  getDay,
  locales: { fr },
});
const FORMATS: Formats = {
  dateFormat: "d",
  weekdayFormat: "EEEE",
  dayFormat: "EEE d",
  dayHeaderFormat: "EEEE d MMMM",
  timeGutterFormat: "HH:mm",
  eventTimeRangeFormat: ({ start, end }) => `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`,
  selectRangeFormat: ({ start, end }) => `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`,
};
const MESSAGES = { showMore: (total: number) => `+ ${total} de plus`, allDay: "" };
const EIGHT_AM = new Date(1970, 0, 1, 8);
/** Drawn as focusable elements: the library makes week events reachable with Tab, not month ones. */
const COMPONENTS: Components<CalendarItem> = { month: { event: MonthItem }, week: { event: WeekItem } };

/** /calendrier: the user's hearings, meetings and reminders, with the deadlines of their cases. */
export function CalendarView() {
  // ?date=2027-01-21&view=week (links from the dashboard): that day's week, or its month without
  // `view`. Today otherwise.
  const linkParams = useSearchParams();
  const linkedDay = linkParams.get("date");
  const linkedMode: CalendarMode = linkParams.get("view") === "week" ? "week" : "month";
  const [chosenMode, setMode] = useState<CalendarMode>(linkedMode);
  // Below Tailwind's `md`: the month as a list, whatever the mode chosen on a wider screen.
  const isPhone = useMediaQuery("(max-width: 767px)");
  const mode = isPhone ? "month" : chosenMode;
  const [date, setDate] = useState(() => toLinkedDate(linkedDay) ?? gridNow());
  // Followed again when a link changes it while the calendar is already open.
  const [followed, setFollowed] = useState({ day: linkedDay, mode: linkedMode });
  if (linkedDay !== followed.day || linkedMode !== followed.mode) {
    setFollowed({ day: linkedDay, mode: linkedMode });
    setDate(toLinkedDate(linkedDay) ?? gridNow());
    setMode(linkedMode);
  }
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; data: CalendarData } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [opened, setOpened] = useState<CalendarItem | null>(null);
  const [form, setForm] = useState<{ open: boolean; event: CalendarEvent | null; draft: EventDraft }>(() => ({
    open: false,
    event: null,
    draft: newDraft(),
  }));

  // Days on screen, as text: the effect below runs again only when they change.
  const { firstDay, endDay } = visibleDays(mode, date);
  const key = `${firstDay} ${endDay} ${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ from: firmInstant(firstDay, "00:00"), to: firmInstant(endDay, "00:00") });
    api<CalendarData>(`/events?${query}`, { signal: controller.signal })
      .then((data) => {
        setLoaded({ key, data });
        setFailed(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setFailed({ key, message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      });
    return () => controller.abort();
  }, [firstDay, endDay, key]);

  const items = useMemo(() => (loaded ? toCalendarItems(loaded.data) : []), [loaded]);
  const error = failed?.key === key ? failed.message : null;
  const loading = !error && loaded?.key !== key;
  const reload = () => setReloadKey((current) => current + 1);

  function move(step: 1 | -1) {
    setDate((current) => (mode === "month" ? addMonths(current, step) : addWeeks(current, step)));
  }

  /** A click on a day (9:00 by default), or on a time slot of the week view. */
  function selectSlot({ start, end, action }: SlotInfo) {
    if (action === "doubleClick") return; // the first click already opened the form
    const wholeDays = mode === "month" || end <= start || differenceInHours(end, start) >= 24;
    const from = wholeDays ? new Date(start.getFullYear(), start.getMonth(), start.getDate(), 9) : start;
    const to = wholeDays || action === "click" ? addHours(from, 1) : end;
    setForm({ open: true, event: null, draft: toDraft(from, to) });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setDate(gridNow())}>
          Aujourd&apos;hui
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => move(-1)}
          aria-label={mode === "month" ? "Mois précédent" : "Semaine précédente"}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => move(1)}
          aria-label={mode === "month" ? "Mois suivant" : "Semaine suivante"}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        <h2 className="text-lg font-semibold first-letter:uppercase" aria-live="polite">
          {periodLabel(mode, date)}
        </h2>
        {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />}

        <div className="ml-auto flex w-full items-center gap-2 md:w-auto">
          <div className="hidden rounded-lg border bg-card p-0.5 md:flex" role="group" aria-label="Affichage">
            {(["month", "week"] as const).map((value) => (
              <Button
                key={value}
                size="sm"
                variant={mode === value ? "secondary" : "ghost"}
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                {value === "month" ? "Mois" : "Semaine"}
              </Button>
            ))}
          </div>
          <Button className="w-full md:w-auto" onClick={() => setForm({ open: true, event: null, draft: newDraft() })}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nouvel événement
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <p className="flex-1">{error} Les événements de cette période ne sont pas affichés.</p>
          <Button variant="outline" size="sm" onClick={reload}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Réessayer
          </Button>
        </div>
      )}

      {isPhone ? (
        !error && <CalendarList month={date} items={items} loading={loading} onSelect={setOpened} />
      ) : (
        <>
          <div className="mizan-calendar h-[calc(100dvh-15rem)] min-h-[34rem]" aria-busy={loading}>
            <Calendar<CalendarItem>
              localizer={localizer}
              culture="fr"
              formats={FORMATS}
              messages={MESSAGES}
              components={COMPONENTS}
              toolbar={false}
              views={["month", "week"]}
              view={mode}
              onView={(view) => (view === "month" || view === "week") && setMode(view)}
              date={date}
              onNavigate={setDate}
              getNow={gridNow}
              events={error ? [] : items}
              eventPropGetter={(item) => ({ className: itemClass(item) })}
              tooltipAccessor={tooltip}
              popup
              drilldownView={null}
              scrollToTime={EIGHT_AM}
              selectable
              onSelectSlot={selectSlot}
              onSelectEvent={setOpened}
              onKeyPressEvent={(item, event) => {
                if ("key" in event && (event.key === "Enter" || event.key === " ")) {
                  event.preventDefault();
                  setOpened(item);
                }
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <Legend className="bg-primary" label={CALENDAR_TYPE_LABELS.HEARING} />
            <Legend className="border border-primary/35 bg-accent" label={CALENDAR_TYPE_LABELS.MEETING} />
            <Legend className="border bg-secondary" label={CALENDAR_TYPE_LABELS.REMINDER} />
            <Legend className="border border-l-3 border-l-muted-foreground bg-card" label="Échéance d'un dossier" />
            <span className="ml-auto">
              {!loading && !error && items.length === 0
                ? "Rien de prévu sur cette période. Cliquez sur un jour pour ajouter un événement."
                : "Heure du Maroc"}
            </span>
          </div>
        </>
      )}
      {isPhone && <p className="text-xs text-muted-foreground">Heure du Maroc</p>}

      <EventDetailsDialog
        item={opened}
        onClose={() => setOpened(null)}
        onEdit={(event) => {
          setOpened(null);
          setForm({ open: true, event, draft: newDraft() });
        }}
        onDeleted={() => {
          setOpened(null);
          reload();
        }}
      />
      <EventFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((current) => ({ ...current, open }))}
        event={form.event}
        draft={form.draft}
        onSaved={(saved) => {
          setDate(toGridDate(saved.start)); // show it, even if it's in another month
          reload();
        }}
      />
    </div>
  );
}

function MonthItem({ event: item }: EventProps<CalendarItem>) {
  const time = itemTime(item);
  return (
    <span role="button" tabIndex={0} className="flex min-w-0">
      {time && <span className="shrink-0 font-medium whitespace-pre tabular-nums">{time} </span>}
      {/* No tooltip of its own: the event's, with its type, time and case, says more. */}
      <span dir="auto" className="min-w-0 truncate text-left">
        {item.title}
      </span>
    </span>
  );
}

/** The library writes the time above it. */
function WeekItem({ event: item }: EventProps<CalendarItem>) {
  const location = item.kind === "event" ? item.event.location : undefined;
  return (
    <span className="block" {...(item.allDay && { role: "button", tabIndex: 0 })}>
      <span dir="auto" className="block truncate text-left font-medium">
        {item.title}
      </span>
      {location && (
        <span dir="auto" className="block truncate text-left opacity-80">
          {location}
        </span>
      )}
    </span>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-3 rounded-[3px] ${className}`} aria-hidden="true" />
      {label}
    </span>
  );
}

function tooltip(item: CalendarItem): string {
  const type = item.kind === "event" ? CALENDAR_TYPE_LABELS[item.event.type] : CALENDAR_TYPE_LABELS.DEADLINE;
  const kase = item.kind === "event" ? item.event.case : item.deadline.case;
  return [type, itemTime(item), isolate(item.title), kase?.reference].filter(Boolean).join(" · ");
}

/** The `?date=` of a link, or null when it's missing or isn't a real day. */
function toLinkedDate(day: string | null): Date | null {
  const valid = dayParam(day);
  return valid ? parseISO(valid) : null;
}

/** First day shown, and the day after the last one. */
function visibleDays(mode: CalendarMode, date: Date): { firstDay: string; endDay: string } {
  const first = startOfWeek(mode === "month" ? startOfMonth(date) : date, WEEK);
  const last = endOfWeek(mode === "month" ? endOfMonth(date) : date, WEEK);
  return { firstDay: format(first, "yyyy-MM-dd"), endDay: format(addDays(last, 1), "yyyy-MM-dd") };
}

/** "janvier 2027", or "18 janv. – 24 janv. 2027" */
function periodLabel(mode: CalendarMode, date: Date): string {
  if (mode === "month") return format(date, "MMMM yyyy", { locale: fr });
  const first = startOfWeek(date, WEEK);
  const last = endOfWeek(date, WEEK);
  const firstFormat = first.getFullYear() === last.getFullYear() ? "d MMM" : "d MMM yyyy";
  return `${format(first, firstFormat, { locale: fr })} – ${format(last, "d MMM yyyy", { locale: fr })}`;
}
