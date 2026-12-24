"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { ServerStatusNotice } from "@/components/server-status-notice";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { checkServer, serverReady } from "@/lib/server-status";
import type { User } from "@/lib/types";

const loginSchema = z.object({
  email: z.email("Adresse email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});
type LoginValues = z.infer<typeof loginSchema>;

/**
 * Optional public demo account, shown to every visitor. NEXT_PUBLIC_ values end up in the browser
 * code, so only an account meant to be public goes here. Both unset (the default) = no demo box.
 */
const DEMO_EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL;
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD;

/**
 * Only paths of this site, so a crafted ?next= can't send the user to another one. Read as the browser
 * reads it: "/\other.site" and "/.//other.site" both leave the site although they start with "/".
 */
function safeNext(next: string | null): string {
  const home = "/tableau-de-bord";
  if (!next?.startsWith("/") || !URL.canParse(next, window.location.origin)) return home;
  const url = new URL(next, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname.startsWith("//")) return home;
  return url.pathname + url.search + url.hash;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  // From lib/api (the session ended while working) or proxy.ts (a link opened without being signed in).
  const reason =
    searchParams.get("session") === "expired"
      ? "Votre session a expiré. Reconnectez-vous pour revenir à la page où vous étiez."
      : searchParams.has("next")
        ? "Connectez-vous pour ouvrir cette page."
        : null;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  // Wake the server up while the user types, instead of when they click.
  useEffect(() => {
    void checkServer({ noticeAfterMs: 3_000 });
  }, []);

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    try {
      await serverReady();
      await api<User>("/auth/login", { method: "POST", body: values });
      router.replace(safeNext(searchParams.get("next")));
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  function fillDemoAccount(email: string, password: string) {
    setFormError(null);
    reset({ email, password });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <FieldGroup>
        {reason && !formError && (
          <p role="status" className="rounded-lg border bg-muted/50 px-3 py-2 text-sm">
            {reason}
          </p>
        )}

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="nom@cabinet.ma"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          <FieldError errors={[errors.email]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Mot de passe</FieldLabel>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.password}
            {...register("password")}
          />
          <FieldError errors={[errors.password]} />
        </Field>

        {formError && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        )}

        <ServerStatusNotice className="bg-muted/50" />

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting && (
            <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
          )}
          {isSubmitting ? "Connexion…" : "Se connecter"}
        </Button>

        {DEMO_EMAIL && DEMO_PASSWORD && (
          <section
            aria-labelledby="demo-account"
            className="flex flex-col gap-3 rounded-lg border bg-muted/50 p-4 text-sm"
          >
            <h2 id="demo-account" className="font-medium">
              Compte de démonstration
            </h2>
            <p className="text-muted-foreground">
              Essayez Mizan avec le compte d&apos;une assistante, partagé entre tous les visiteurs.
              N&apos;ajoutez que des documents fictifs : leur texte est envoyé à des services
              d&apos;IA externes.
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => fillDemoAccount(DEMO_EMAIL, DEMO_PASSWORD)}
            >
              Remplir avec le compte démo
            </Button>
          </section>
        )}
      </FieldGroup>
    </form>
  );
}
