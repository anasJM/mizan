import { Suspense } from "react";
import type { Metadata } from "next";
import { CalendarPage } from "@/components/calendar/calendar-page";

export const metadata: Metadata = { title: "Calendrier · Mizan AI" };

// Every role: the backend only returns the events and deadlines the user can see.
export default function Page() {
  return (
    // useSearchParams (the day to show, ?date=) needs a Suspense boundary to be prerendered.
    <Suspense>
      <CalendarPage />
    </Suspense>
  );
}
