import { addMinutes, endOfDay, min, parseISO } from "date-fns";
import { deadlineState } from "@/lib/format";
import { firmTime, toGridDate } from "@/lib/firm-time";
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

/** Styles in calendar.css. Deadlines are colored by urgency, like on the case page. */
export function itemClass(item: CalendarItem): string {
  if (item.kind === "deadline") return `cal-deadline cal-deadline-${deadlineState(item.deadline)}`;
  return `cal-${item.event.type.toLowerCase()}`;
}

/** "09:30" for an event; nothing for a deadline, which is a whole day. */
export function itemTime(item: CalendarItem): string | null {
  return item.kind === "event" ? firmTime(item.event.start) : null;
}
