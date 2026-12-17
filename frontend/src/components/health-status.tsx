"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type HealthResponse = {
  status: string;
  db: string;
};

type HealthState =
  | { kind: "loading" }
  | { kind: "ok"; db: string }
  | { kind: "error" };

/**
 * Calls the backend through the same-origin /api rewrite.
 * Temporary Day 1 component to prove Vercel → Render → Atlas works.
 */
export function HealthStatus() {
  const [state, setState] = useState<HealthState>({ kind: "loading" });

  const check = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as HealthResponse;
      setState({ kind: "ok", db: body.db });
    } catch {
      setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    // Fetching once on mount is intended here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
  }, [check]);

  if (state.kind === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Vérification de la connexion…
      </p>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex items-center justify-between gap-3">
        <Badge variant="destructive">Backend injoignable</Badge>
        <Button variant="outline" size="sm" onClick={() => void check()}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  const dbUp = state.db === "up";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="success">Backend : OK</Badge>
      <Badge variant={dbUp ? "success" : "destructive"}>
        Base de données : {dbUp ? "OK" : "indisponible"}
      </Badge>
    </div>
  );
}
