import { Suspense } from "react";
import type { Metadata } from "next";
import { BrandPanel } from "./brand-panel";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion · Mizan AI" };

export default function LoginPage() {
  return (
    <div className="flex flex-1 flex-col bg-card lg:grid lg:grid-cols-2">
      <BrandPanel />
      <main className="flex flex-1 justify-center px-6 py-8 sm:items-center lg:py-6">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-semibold">Connexion</h1>
            <p className="text-sm text-balance text-muted-foreground">
              Utilisez les identifiants fournis par l&apos;administrateur du cabinet.
            </p>
          </div>
          {/* LoginForm reads ?next= from the URL, which needs a Suspense boundary. */}
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
