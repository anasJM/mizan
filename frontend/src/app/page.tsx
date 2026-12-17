import { Logo } from "@/components/brand/logo";
import { HealthStatus } from "@/components/health-status";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

// Temporary Day 1 page. From Day 2, "/" redirects to /tableau-de-bord.
export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size="lg" />
          <p className="text-muted-foreground">
            La gestion de votre cabinet, assistée par l&apos;IA.
          </p>
        </div>

        <Card className="w-full">
          <CardHeader>
            <CardTitle className="font-semibold">État du système</CardTitle>
            <CardDescription>
              Connexion au serveur et à la base de données.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <HealthStatus />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
