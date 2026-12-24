import { addMinutes, endOfDay, min, parseISO } from "date-fns";
import { isolate } from "@/components/bidi-text";
import { deadlineState } from "@/lib/format";
import { firmTime, toGridDate } from "@/lib/firm-time";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { CalendarData, CalendarDeadline, CalendarEvent } from "@/lib/types";

/** What the calendar grid draws: an event, or a case deadline (all day, read-only). */
export type CalendarItem = { id: string; title: string; start: Date; end: Date; allDay: boolean } & (
  | { kind: "event"; event: CalendarEvent }
  | { kind: "deadline"; deadline: CalendarDeadline }
);

/** How long an event without an end is drawn in the week view. */
const DEFAULT_MINUTES = 30;

export function toCalendarItems({ events, deadlines }: CalendarData): CalendarItem[] {
  return [
    ...deadlines.map((deadline): CalendarItem => {
      const day = parseISO(deadline.dueDate);
      return { kind: "deadline", deadline, id: deadline.id, title: deadline.title, start: day, end: day, allDay: true };
    }),
    ...events.map((event): CalendarItem => {
      const start = toGridDate(event.start);
      const end = event.end ? toGridDate(event.end) : min([addMinutes(start, DEFAULT_MINUTES), endOfDay(start)]);
      return { kind: "event", event, id: event.id, title: event.title, start, end, allDay: false };
    }),
  ];
}

/** Done, so of no use to see what is left: hidden until asked for. */
export function isDoneDeadline(item: CalendarItem): boolean {
  return item.kind === "deadline" && item.deadline.done;
}

export function itemCase(item: CalendarItem) {
  return item.kind === "event" ? item.event.case : item.deadline.case;
}

/**
 * Where an event is held: the court of the case for a hearing (a meeting about the case is at the
 * office), unless the place typed already names it, then that place (room, office…).
 */
export function eventPlaces(event: CalendarEvent): string[] {
  const { location } = event;
  const court = event.type === "HEARING" ? event.case?.court : undefined;
  return [court && !location?.includes(court) ? court : undefined, location].flatMap((place) => place ?? []);
}

/** "Audience de plaidoirie" → "Plaidoirie": on a small tile, the color already says "Audience". */
export function shortTitle(item: CalendarItem): string {
  if (item.kind !== "event" || item.event.type !== "HEARING") return item.title;
  const rest = item.title.replace(/^audience\s*(?:[:–-]|(?:de la|de l['’]|des|de|du)(?=[\s’'])|d['’])\s*/i, "").trim();
  return rest.charAt(0).toLocaleUpperCase("fr") + rest.slice(1);
}

/** Everything a tile can't show, one fact per line: its tooltip, and its name for a screen reader. */
export function itemSummary(item: CalendarItem): string {
  const type = item.kind === "event" ? CALENDAR_TYPE_LABELS[item.event.type] : CALENDAR_TYPE_LABELS.DEADLINE;
  const state = item.kind === "deadline" ? deadlineState(item.deadline) : null;
  const kase = itemCase(item);
  return [
    [type, state === "overdue" ? "en retard" : state === "done" ? "terminée" : itemTime(item)].filter(Boolean).join(" · "),
    isolate(item.title),
    kase && `${kase.reference} · ${isolate(kase.title)}`,
    ...(item.kind === "event" ? eventPlaces(item.event).map(isolate) : []),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Styles in calendar.css. Deadlines are colored by urgency, like on the case page. */
export function itemClass(item: CalendarItem): string {
  if (item.kind === "deadline") return `cal-deadline cal-deadline-${deadlineState(item.deadline)}`;
  return `cal-${item.event.type.toLowerCase()}`;
}

/** "09:30" for an event; nothing for a deadline, which is a whole day. */
export function itemTime(item: CalendarItem): string | null {
  return item.kind === "event" ? firmTime(item.event.start) : null;
}
