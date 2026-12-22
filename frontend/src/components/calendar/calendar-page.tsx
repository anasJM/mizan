"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The calendar only runs in the browser (it needs today's date and measures the screen), and its
 * library is only downloaded when this page opens.
 */
export const CalendarPage = dynamic(
  () => import("@/components/calendar/calendar-view").then((module) => module.CalendarView),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement du calendrier">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-[34rem] w-full" />
      </div>
    ),
  },
);
