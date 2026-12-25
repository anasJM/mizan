import { useEffect, useRef, useState } from "react";
import { addMonths, format, isSameMonth, max, startOfMonth } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays, ChevronRight, History } from "lucide-react";
import { BidiText, CaseName } from "@/components/bidi-text";
import {
  eventPlaces,
  itemCase,
  itemClass,
  itemTime,
  type CalendarItem,
} from "@/components/calendar/calendar-items";
import { IconDisc } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { deadlineState } from "@/lib/format";
import { gridNow } from "@/lib/firm-time";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

/** A day to bring into view, once: a new object asks again for the same day. */
export type ListFocus = { day: string };

type CalendarListProps = {
  /** Any day of the month to show. */
  month: Date;
  /** What the month grid would draw: it also holds a few days of the months around. */
  items: CalendarItem[];
  loading: boolean;
  focus: ListFocus | null;
  onSelect: (item: CalendarItem) => void;
  onNextMonth: () => void;
};

/**
 * The month as a list, day by day: the "Liste" view, and the only one on a phone, where a day of the
 * grid is too narrow to read a title. The current month starts today; the days before are one click
 * away.
 */
export function CalendarList({ month, items, loading, focus, onSelect, onNextMonth }: CalendarListProps) {
  const monthKey = format(month, "yyyy-MM");
  const today = format(gridNow(), "yyyy-MM-dd");
  const [pastShownFor, setPastShownFor] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const handledFocus = useRef<ListFocus | null>(null);

  const groups = groupByDay(month, items);
  const past = today.startsWith(monthKey) ? groups.filter(({ key }) => key < today) : [];
  // Asked to show a day already past: the days before can't be hidden.
  const focusOnPast = focus !== null && focus.day < today && focus.day.startsWith(monthKey);
  const pastShown = focusOnPast || pastShownFor === monthKey;
  const shown = pastShown ? groups : groups.slice(past.length);

  // The day of a link, or of the event just added: it can be far down the month.
  useEffect(() => {
    if (loading || !focus || handledFocus.current === focus) return;
    handledFocus.current = focus;
    const days = [...(container.current?.querySelectorAll<HTMLElement>("[data-day]") ?? [])];
    const index = days.findIndex((element) => (element.dataset.day ?? "") >= focus.day);
    if (index > 0) days[index].scrollIntoView({ block: "start" });
  }, [loading, focus]);

  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Chargement des événements">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }

  const pastItems = past.flatMap((group) => group.items);
  const overdue = pastItems.filter((item) => item.kind === "deadline" && deadlineState(item.deadline) === "overdue").length;

  return (
    <div ref={container} className="flex flex-col gap-4">
      {past.length > 0 && !focusOnPast && (
        <Button
          variant="outline"
          className="h-auto min-h-9 self-start whitespace-normal text-left"
          aria-expanded={pastShown}
          onClick={() => setPastShownFor(pastShown ? null : monthKey)}
        >
          <History data-icon="inline-start" aria-hidden="true" />
          <span>
            {pastShown ? "Masquer les jours passés" : "Voir les jours passés"} ({pastItems.length})
            {!pastShown && overdue > 0 && (
              <span className="text-destructive">
                , dont {overdue} {overdue > 1 ? "échéances" : "échéance"} en retard
              </span>
            )}
          </span>
        </Button>
      )}

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-2 surface px-6 py-12 text-center">
          <IconDisc>
            <CalendarDays />
          </IconDisc>
          <p className="text-sm text-muted-foreground">
            {past.length > 0 ? "Plus rien de prévu ce mois-ci." : "Rien de prévu ce mois-ci."}
          </p>
        </div>
      ) : (
        <ol className="flex flex-col gap-4">
          {shown.map(({ key, day, items: ofDay }) => (
            <li key={key} data-day={key} className="scroll-mt-20">
              <h3 className={cn("mb-1.5 text-sm font-medium first-letter:uppercase", key === today && "text-primary")}>
                {format(day, "EEEE d MMMM", { locale: fr })}
                {key === today && " · aujourd'hui"}
              </h3>
              <ul className="surface divide-y overflow-hidden">
                {ofDay.map((item) => (
                  <li key={`${item.kind}-${item.id}`}>
                    <Row item={item} onSelect={onSelect} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      <Button variant="ghost" className="self-center text-muted-foreground" onClick={onNextMonth}>
        <span className="first-letter:uppercase">{format(addMonths(month, 1), "MMMM yyyy", { locale: fr })}</span>
        <ChevronRight data-icon="inline-end" aria-hidden="true" />
      </Button>
    </div>
  );
}

function Row({ item, onSelect }: { item: CalendarItem; onSelect: (item: CalendarItem) => void }) {
  const type = item.kind === "event" ? CALENDAR_TYPE_LABELS[item.event.type] : CALENDAR_TYPE_LABELS.DEADLINE;
  const kase = itemCase(item);
  const state = item.kind === "deadline" ? deadlineState(item.deadline) : null;
  const places = item.kind === "event" ? eventPlaces(item.event) : [];
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="flex w-full items-start gap-3 px-3 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted"
    >
      <span className={cn("cal-mark mt-1 h-4 w-1.5 shrink-0 rounded-full", itemClass(item))} aria-hidden="true" />
      <span className="w-11 shrink-0 text-sm font-medium tabular-nums">{itemTime(item) ?? "—"}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-sm font-medium break-words", state === "done" && "text-muted-foreground line-through")}>
          <BidiText>{item.title}</BidiText>
        </span>
        <span className="block text-xs break-words text-muted-foreground">
          {type}
          {state === "overdue" && <span className="font-medium text-destructive"> en retard</span>}
          {state === "done" && " faite"}
          {places.map((place) => (
            <span key={place}>
              {" · "}
              <BidiText>{place}</BidiText>
            </span>
          ))}
        </span>
        {kase && (
          <span className="block text-xs break-words text-muted-foreground">
            <CaseName kase={kase} />
          </span>
        )}
      </span>
    </button>
  );
}

type DayGroup = { key: string; day: Date; items: CalendarItem[] };

/** The month's items by day, in order; on a day, deadlines first (they have no time). */
function groupByDay(month: Date, items: CalendarItem[]): DayGroup[] {
  const first = startOfMonth(month);
  const days = new Map<string, DayGroup>();
  const sorted = items
    // An event that began last month and is still going on is listed on the 1st.
    .map((item) => ({ item, day: item.end >= first ? max([item.start, first]) : item.start }))
    .filter(({ day }) => isSameMonth(day, month))
    .sort((a, b) => a.day.getTime() - b.day.getTime() || Number(b.item.allDay) - Number(a.item.allDay));
  for (const { item, day } of sorted) {
    const key = format(day, "yyyy-MM-dd");
    const group = days.get(key);
    if (group) group.items.push(item);
    else days.set(key, { key, day, items: [item] });
  }
  return [...days.values()];
}
