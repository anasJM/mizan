import { addHours, format } from "date-fns";
import type { PickedCase } from "@/components/documents/case-picker";
import { gridNow } from "@/lib/firm-time";
import type { EventType } from "@/lib/types";

/** What a new event's form starts with. Day and times are in the firm's time. */
export type EventDraft = {
  day: string;
  /** "" when unknown: the form then asks for it. */
  startTime: string;
  endTime: string;
  /** Set by the page the form is opened from: can't be changed in the form. */
  case?: PickedCase;
  type?: EventType;
  title?: string;
  reminderMinutesBefore?: number;
  /** The document whose AI-found date is being added. */
  sourceDocument?: { id: string; title: string };
};

/** Form values for a period of the calendar grid; an end past midnight stops at 23:59. */
export function toDraft(start: Date, end: Date): EventDraft {
  const day = format(start, "yyyy-MM-dd");
  return {
    day,
    startTime: format(start, "HH:mm"),
    endTime: format(end, "yyyy-MM-dd") === day ? format(end, "HH:mm") : "23:59",
  };
}

/** "Nouvel événement": today, at the next full hour, for one hour. */
export function newDraft(): EventDraft {
  const now = gridNow();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.min(now.getHours() + 1, 23));
  return toDraft(start, addHours(start, 1));
}
