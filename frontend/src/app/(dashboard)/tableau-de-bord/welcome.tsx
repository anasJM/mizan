"use client";

import { useCurrentUser } from "@/components/auth/current-user-provider";

export function Welcome() {
  const { user } = useCurrentUser();
  return (
    <div>
      <h2 className="text-2xl font-semibold tracking-tight">Bonjour, {user.name}</h2>
      <p className="text-muted-foreground">Voici l&apos;essentiel de votre cabinet.</p>
    </div>
  );
}
