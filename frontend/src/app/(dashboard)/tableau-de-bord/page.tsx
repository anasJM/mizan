import { Suspense } from "react";
import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export const metadata: Metadata = { title: "Tableau de bord · Mizan AI" };

// Every role: the backend only counts the cases the user can see.
export default function DashboardPage() {
  return (
    // useSearchParams (the period, ?period=) needs a Suspense boundary to be prerendered.
    <Suspense>
      <DashboardView />
    </Suspense>
  );
}
