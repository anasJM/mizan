import { Suspense } from "react";
import type { Metadata } from "next";
import { BrandPanel } from "./brand-panel";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion" };

export default function LoginPage() {
  return (
    <div className="flex flex-1 flex-col bg-card lg:grid lg:grid-cols-2">
      <BrandPanel />
      <main className="flex flex-1 justify-center px-6 py-8 sm:items-center lg:py-6">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 className="title-page">Connexion</h1>
            <p className="text-sm text-muted-foreground">Accédez à l&apos;espace de votre cabinet.</p>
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
