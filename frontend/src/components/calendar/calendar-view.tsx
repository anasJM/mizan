"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  addDays,
  addHours,
  addMonths,
  addWeeks,
  differenceInHours,
  differenceInMinutes,
  endOfMonth,
  endOfWeek,
  format,
  getDay,
  isSameMonth,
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
import "@/components/calendar/calendar.css";
import { CalendarList, type ListFocus } from "@/components/calendar/calendar-list";
import {
  eventPlaces,
  isDoneDeadline,
  itemCase,
  itemClass,
  itemSummary,
  itemTime,
  shortTitle,
  toCalendarItems,
  type CalendarItem,
} from "@/components/calendar/calendar-items";
import { EventDetailsDialog } from "@/components/calendar/event-details-dialog";
import { newDraft, toDraft, type EventDraft } from "@/components/calendar/event-draft";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { useQuickCreate } from "@/components/layout/quick-create";
import { PageHeader } from "@/components/page-header";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api, ApiError } from "@/lib/api";
import { firmDay, firmInstant, gridNow, toGridDate } from "@/lib/firm-time";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { CalendarData, CalendarEvent } from "@/lib/types";
import { dayParam, oneOf } from "@/lib/use-filter-params";
import { useMediaQuery } from "@/lib/use-media-query";
import { useStoredFlag } from "@/lib/use-stored-flag";

const MODES = ["month", "week", "list"] as const;
type CalendarMode = (typeof MODES)[number];
const MODE_OPTIONS = [
  { value: "month", label: "Mois" },
  { value: "week", label: "Semaine" },
  { value: "list", label: "Liste" },
] as const;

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
  // ?date=2027-01-21&view=week (links from the dashboard): that day's week, its month without
  // `view`, or its month as a list (`view=list`). Today otherwise.
  const linkParams = useSearchParams();
  const linkedDay = linkParams.get("date");
  const linkedMode: CalendarMode = oneOf(linkParams.get("view"), MODES) ?? "month";
  const [chosenMode, setMode] = useState<CalendarMode>(linkedMode);
  // Below Tailwind's `md`: the list, whatever the mode chosen on a wider screen.
  const isPhone = useMediaQuery("(max-width: 767px)");
  const mode = isPhone ? "list" : chosenMode;
  const [date, setDate] = useState(() => toLinkedDate(linkedDay) ?? gridNow());
  // Only the list needs it: the grid shows the whole period at once.
  const [focus, setFocus] = useState(() => toFocus(linkedDay));
  // Followed again when a link changes it while the calendar is already open.
  const [followed, setFollowed] = useState({ day: linkedDay, mode: linkedMode });
  if (linkedDay !== followed.day || linkedMode !== followed.mode) {
    setFollowed({ day: linkedDay, mode: linkedMode });
    setDate(toLinkedDate(linkedDay) ?? gridNow());
    setFocus(toFocus(linkedDay));
    setMode(linkedMode);
  }
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; period: string; data: CalendarData } | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [opened, setOpened] = useState<CalendarItem | null>(null);
  const [form, setForm] = useState<{ open: boolean; event: CalendarEvent | null; draft: EventDraft }>(() => ({
    open: false,
    event: null,
    draft: newDraft(),
  }));

  // Days on screen, as text: the effect below runs again only when they change.
  const { firstDay, endDay } = visibleDays(mode, date);
  // `eventsVersion`: an event added with the top bar's "Nouveau".
  const { eventsVersion } = useQuickCreate();
  const period = `${firstDay} ${endDay}`;
  const key = `${period} ${reloadKey} ${eventsVersion}`;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ from: firmInstant(firstDay, "00:00"), to: firmInstant(endDay, "00:00") });
    api<CalendarData>(`/events?${query}`, { signal: controller.signal })
      .then((data) => {
        setLoaded({ key, period: `${firstDay} ${endDay}`, data });
        setFailed(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setFailed({ key, message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      });
    return () => controller.abort();
  }, [firstDay, endDay, key]);

  const [showDone, setShowDone] = useStoredFlag("mizan.calendar.done");
  const allItems = useMemo(() => (loaded ? toCalendarItems(loaded.data) : []), [loaded]);
  const items = useMemo(() => (showDone ? allItems : allItems.filter((item) => !isDoneDeadline(item))), [allItems, showDone]);
  // The list shows the month alone, the grid also the days around it.
  const doneCount = allItems.filter(
    (item) => isDoneDeadline(item) && (mode !== "list" || isSameMonth(item.start, date)),
  ).length;
  const error = failed?.key === key ? failed.message : null;
  const loading = !error && loaded?.key !== key;
  const reload = () => setReloadKey((current) => current + 1);

  function move(step: 1 | -1) {
    setFocus(null);
    setDate((current) => (mode === "week" ? addWeeks(current, step) : addMonths(current, step)));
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
      <PageHeader title="Calendrier">
        <Button onClick={() => setForm({ open: true, event: null, draft: newDraft() })}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nouvel événement
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => {
            setDate(gridNow());
            setFocus({ day: format(gridNow(), "yyyy-MM-dd") });
          }}
        >
          Aujourd&apos;hui
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => move(-1)}
          aria-label={mode === "week" ? "Semaine précédente" : "Mois précédent"}
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => move(1)}
          aria-label={mode === "week" ? "Semaine suivante" : "Mois suivant"}
        >
          <ChevronRight aria-hidden="true" />
        </Button>
        <h2 className="font-display text-xl font-semibold first-letter:uppercase" aria-live="polite">
          {periodLabel(mode, date)}
        </h2>
        {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Chargement" />}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 max-md:w-full md:ml-auto">
          {!loading && !error && doneCount > 0 && (
            <label className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
              <Checkbox checked={showDone} onCheckedChange={(checked) => setShowDone(checked === true)} />
              Échéances terminées ({doneCount})
            </label>
          )}
          <SegmentedControl label="Affichage" options={MODE_OPTIONS} value={mode} onChange={setMode} className="hidden md:flex" />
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

      {mode === "list" ? (
        !error && (
          <CalendarList
            month={date}
            items={items}
            // Reloaded after a change: the list stays on screen, and where it was scrolled to.
            loading={loading && loaded?.period !== period}
            focus={focus}
            onSelect={setOpened}
            onNextMonth={() => {
              move(1);
              window.scrollTo({ top: 0 });
            }}
          />
        )
      ) : (
        <>
          <div className="mizan-calendar h-[calc(100dvh-18.5rem)] min-h-[34rem]" aria-busy={loading}>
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
              tooltipAccessor={itemSummary}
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
      {mode === "list" && <p className="text-xs text-muted-foreground">Heure du Maroc</p>}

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
          setFocus(toFocus(firmDay(saved.start)));
          reload();
        }}
      />
    </div>
  );
}

function MonthItem({ event }: EventProps<CalendarItem>) {
  return <Tile item={event} />;
}

/** "09:30 Plaidoirie 0008". The number is the end of the case's reference, when there is room. */
function Tile({ item }: { item: CalendarItem }) {
  const time = itemTime(item);
  const reference = itemCase(item)?.reference;
  return (
    <span className="@container block">
      <span role="button" tabIndex={0} aria-label={itemSummary(item)} className="flex min-w-0 gap-1">
        {time && <span className="shrink-0 font-medium tabular-nums">{time}</span>}
        {/* No tooltip of its own: the event's says more. */}
        <span dir="auto" className="min-w-0 flex-1 truncate text-left">
          {shortTitle(item)}
        </span>
        {reference && (
          <>
            <span className="hidden shrink-0 tabular-nums @min-[8.5rem]:inline @min-[13rem]:hidden">
              {reference.split("-").at(-1)}
            </span>
            <span className="hidden shrink-0 tabular-nums @min-[13rem]:inline">{reference}</span>
          </>
        )}
      </span>
    </span>
  );
}

/** The time on the title's line: half an hour has room for two lines only. */
function WeekItem({ event: item }: EventProps<CalendarItem>) {
  if (item.allDay) return <Tile item={item} />;
  const reference = itemCase(item)?.reference;
  const places = item.kind === "event" ? eventPlaces(item.event) : [];
  // Whole lines only (1.25 em each, two per half hour, see calendar.css): no line cut in half.
  const lines = Math.max(1, Math.floor(differenceInMinutes(item.end, item.start) / 15));
  return (
    <span className="block overflow-hidden" style={{ maxHeight: `${lines * 1.25}em` }}>
      <span className="block font-medium">
        <span className="tabular-nums">{itemTime(item)}</span> <bdi>{shortTitle(item)}</bdi>
      </span>
      {places.map((place) => (
        <span key={place} className="block">
          <bdi>{place}</bdi>
        </span>
      ))}
      {reference && <span className="block">{reference}</span>}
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

/** The `?date=` of a link, or null when it's missing or isn't a real day. */
function toLinkedDate(day: string | null): Date | null {
  const valid = dayParam(day);
  return valid ? parseISO(valid) : null;
}

function toFocus(day: string | null): ListFocus | null {
  const valid = dayParam(day);
  return valid ? { day: valid } : null;
}

/** First day shown, and the day after the last one. */
function visibleDays(mode: CalendarMode, date: Date): { firstDay: string; endDay: string } {
  const first = startOfWeek(mode === "week" ? date : startOfMonth(date), WEEK);
  const last = endOfWeek(mode === "week" ? date : endOfMonth(date), WEEK);
  return { firstDay: format(first, "yyyy-MM-dd"), endDay: format(addDays(last, 1), "yyyy-MM-dd") };
}

/** "janvier 2027", or "18 janv. – 24 janv. 2027" */
function periodLabel(mode: CalendarMode, date: Date): string {
  if (mode !== "week") return format(date, "MMMM yyyy", { locale: fr });
  const first = startOfWeek(date, WEEK);
  const last = endOfWeek(date, WEEK);
  const firstFormat = first.getFullYear() === last.getFullYear() ? "d MMM" : "d MMM yyyy";
  return `${format(first, firstFormat, { locale: fr })} – ${format(last, "d MMM yyyy", { locale: fr })}`;
}
