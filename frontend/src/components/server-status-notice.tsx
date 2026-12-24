"use client";

import { useEffect, useState } from "react";
import { RefreshCw, ServerCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkServer, useServerStatus } from "@/lib/server-status";
import { cn } from "@/lib/utils";

/** What a start usually takes on Render. The bar stops just before the end until the server answers. */
const EXPECTED_SECONDS = 60;

/** "Démarrage du serveur…" while the backend wakes up. Shows nothing when it answers normally. */
export function ServerStatusNotice({ className }: { className?: string }) {
  const status = useServerStatus();
  return (
    // Always in the page: screen readers only announce changes inside an existing live region.
    <div role="status">
      {status.kind === "starting" && (
        <div className={cn("rounded-lg border bg-card px-4 py-3 text-sm", className)}>
          <p className="flex items-center gap-2 font-medium">
            <ServerCog className="size-4 shrink-0 text-primary" aria-hidden="true" />
            Démarrage du serveur…
          </p>
          <p className="mt-1 text-muted-foreground">
            Il était en veille. Comptez environ une minute, la suite se fera toute seule.
          </p>
          <StartProgress since={status.since} />
        </div>
      )}
      {status.kind === "down" && (
        <div className={cn("flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3 text-sm", className)}>
          <p className="min-w-48 flex-1">Le serveur ne répond pas. Vérifiez votre connexion, puis réessayez.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void checkServer({ noticeAfterMs: 0 })}>
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Réessayer
          </Button>
        </div>
      )}
    </div>
  );
}

function StartProgress({ since }: { since: number }) {
  const [now, setNow] = useState(since);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  return (
    // Hidden from screen readers: a number changing every second would be read out loud.
    <div className="mt-3 flex items-center gap-3" aria-hidden="true">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500"
          style={{ width: `${Math.min(95, 5 + (seconds / EXPECTED_SECONDS) * 90)}%` }}
        />
      </div>
      <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{seconds} s</span>
    </div>
  );
}
