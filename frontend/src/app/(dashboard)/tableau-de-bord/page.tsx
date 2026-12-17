import type { Metadata } from "next";
import { HealthStatus } from "@/components/health-status";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Welcome } from "./welcome";

export const metadata: Metadata = { title: "Tableau de bord · Mizan AI" };

// Placeholder until Day 9 (hearings, deadlines, recent documents, admin stats).
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6">
      <Welcome />
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle className="font-semibold">État du système</CardTitle>
          <CardDescription>Connexion au serveur et à la base de données.</CardDescription>
        </CardHeader>
        <CardContent>
          <HealthStatus />
        </CardContent>
      </Card>
    </div>
  );
}
