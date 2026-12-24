import { format, isSameDay, isSameMonth, max, startOfMonth } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarDays } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { itemClass, itemTime, type CalendarItem } from "@/components/calendar/calendar-items";
import { Skeleton } from "@/components/ui/skeleton";
import { deadlineState } from "@/lib/format";
import { gridNow } from "@/lib/firm-time";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type CalendarListProps = {
  /** Any day of the month to show. */
  month: Date;
  /** What the month grid would draw: it also holds a few days of the months around. */
  items: CalendarItem[];
  loading: boolean;
  onSelect: (item: CalendarItem) => void;
};

/** The month as a list, day by day: on a phone, a day of the grid is too narrow to read a title. */
export function CalendarList({ month, items, loading, onSelect }: CalendarListProps) {
  if (loading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Chargement des événements">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }

  const days = groupByDay(month, items);
  if (days.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border bg-card px-6 py-12 text-center">
        <CalendarDays className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Rien de prévu ce mois-ci.</p>
      </div>
    );
  }

  return (
    <ol className="flex flex-col gap-4">
      {days.map(({ day, items: ofDay }) => {
        const today = isSameDay(day, gridNow());
        return (
          <li key={day.toISOString()}>
            <h3 className={cn("mb-1.5 text-sm font-medium first-letter:uppercase", today && "text-primary")}>
              {format(day, "EEEE d MMMM", { locale: fr })}
              {today && " · aujourd'hui"}
            </h3>
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
              {ofDay.map((item) => (
                <li key={`${item.kind}-${item.id}`}>
                  <Row item={item} onSelect={onSelect} />
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

function Row({ item, onSelect }: { item: CalendarItem; onSelect: (item: CalendarItem) => void }) {
  const type = item.kind === "event" ? CALENDAR_TYPE_LABELS[item.event.type] : CALENDAR_TYPE_LABELS.DEADLINE;
  const kase = item.kind === "event" ? item.event.case : item.deadline.case;
  const location = item.kind === "event" ? item.event.location : undefined;
  const state = item.kind === "deadline" ? deadlineState(item.deadline) : null;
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
          {kase && ` · ${kase.reference}`}
          {location && (
            <>
              {" · "}
              <BidiText>{location}</BidiText>
            </>
          )}
        </span>
      </span>
    </button>
  );
}

/** The month's items by day, in order; on a day, deadlines first (they have no time). */
function groupByDay(month: Date, items: CalendarItem[]): { day: Date; items: CalendarItem[] }[] {
  const first = startOfMonth(month);
  const days = new Map<string, { day: Date; items: CalendarItem[] }>();
  const sorted = items
    // An event that began last month and is still going on is listed on the 1st.
    .map((item) => ({ item, day: item.end >= first ? max([item.start, first]) : item.start }))
    .filter(({ day }) => isSameMonth(day, month))
    .sort((a, b) => a.day.getTime() - b.day.getTime() || Number(b.item.allDay) - Number(a.item.allDay));
  for (const { item, day } of sorted) {
    const key = format(day, "yyyy-MM-dd");
    const group = days.get(key);
    if (group) group.items.push(item);
    else days.set(key, { day, items: [item] });
  }
  return [...days.values()];
}
