import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { Welcome } from "./welcome";

export const metadata: Metadata = { title: "Tableau de bord · Mizan AI" };

// Every role: the backend only sends what the user can see, and the firm's figures only to admins.
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <Welcome />
      <DashboardView />
    </div>
  );
}
