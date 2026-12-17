import { Suspense } from "react";
import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion · Mizan AI" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo variant="stacked" priority />
          <p className="text-muted-foreground">
            La gestion de votre cabinet, assistée par l&apos;IA.
          </p>
        </div>

        <Card className="w-full">
          <CardHeader>
            <CardTitle className="font-semibold">Connexion</CardTitle>
            <CardDescription>
              Utilisez les identifiants fournis par l&apos;administrateur du cabinet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* LoginForm reads ?next= from the URL, which needs a Suspense boundary. */}
            <Suspense>
              <LoginForm />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
