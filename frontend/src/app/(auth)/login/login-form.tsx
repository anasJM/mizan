"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { PivotDivider } from "@/components/brand/pivot";
import { ServerStatusNotice } from "@/components/server-status-notice";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { api, ApiError } from "@/lib/api";
import { DEMO_ACCOUNT } from "@/lib/demo-account";
import { checkServer, serverReady } from "@/lib/server-status";
import type { User } from "@/lib/types";

const loginSchema = z.object({
  email: z.email("Adresse email invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});
type LoginValues = z.infer<typeof loginSchema>;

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
  const [passwordShown, setPasswordShown] = useState(false);
  // Pending until the next page is on screen, so the button can't be clicked again in between.
  const [isLeaving, startLeaving] = useTransition();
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
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });
  const busy = isSubmitting || isLeaving;
  const demoAccount = DEMO_ACCOUNT;

  // Wake the server up while the user types, instead of when they click.
  useEffect(() => {
    void checkServer({ noticeAfterMs: 3_000 });
  }, []);

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    try {
      await serverReady();
      await api<User>("/auth/login", { method: "POST", body: values });
      startLeaving(() => router.replace(safeNext(searchParams.get("next"))));
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "Une erreur est survenue.");
      // Wrong email or password: ready to type it again.
      if (error instanceof ApiError && error.status === 401) setFocus("password", { shouldSelect: true });
    }
  }

  function signInWithDemoAccount(account: LoginValues) {
    reset(account);
    void handleSubmit(onSubmit)();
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
            className="h-10"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          <FieldError errors={[errors.email]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Mot de passe</FieldLabel>
          <InputGroup className="h-10">
            <InputGroupInput
              id="password"
              type={passwordShown ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={!!errors.password}
              {...register("password")}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-sm"
                aria-label={passwordShown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                onClick={() => setPasswordShown((shown) => !shown)}
              >
                {passwordShown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
          <FieldError errors={[errors.password]} />
        </Field>

        {formError && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        )}

        {/* Together: the notice is an empty element most of the time, and would leave a gap. */}
        <div>
          <ServerStatusNotice className="mb-5 bg-muted/50" />
          <Button type="submit" disabled={busy} className="h-10 w-full">
            {busy && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />}
            {busy ? "Connexion…" : "Se connecter"}
          </Button>
          <p className="mt-3 text-center text-sm text-balance text-muted-foreground">
            Mot de passe oublié ? Demandez à l&apos;administrateur du cabinet.
          </p>
        </div>

        {demoAccount && (
          <section aria-label="Compte de démonstration" className="flex flex-col gap-3">
            <PivotDivider className="mb-2" />
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="h-10 w-full"
              aria-describedby="demo-account-notice"
              onClick={() => signInWithDemoAccount(demoAccount)}
            >
              Essayer la démo
            </Button>
            {/* Where the text goes is said in the upload form, to this account only. */}
            <p id="demo-account-notice" className="text-center text-xs text-muted-foreground">
              Compte partagé, documents fictifs uniquement.
            </p>
          </section>
        )}
      </FieldGroup>
    </form>
  );
}
