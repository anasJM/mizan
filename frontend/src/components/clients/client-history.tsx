"use client";

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, RefreshCw } from "lucide-react";
import { ActivityTimeline } from "@/components/activity-timeline";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import type { ActivityEntry, Paginated } from "@/lib/types";

const PAGE_SIZE = 20;

type HistoryState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; entries: ActivityEntry[]; total: number; page: number };

/**
 * The client's automatic activity timeline, newest first: the client's own changes and those
 * of its cases (the API leaves out cases the reader can't access). Reloads when reloadKey changes.
 */
export function ClientHistory({ clientId, reloadKey }: { clientId: string; reloadKey: number }) {
  const [state, setState] = useState<HistoryState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<ActivityEntry>>(`/clients/${clientId}/history?page=1&limit=${PAGE_SIZE}`, {
      signal: controller.signal,
    })
      .then((result) => setState({ kind: "ready", entries: result.data, total: result.total, page: 1 }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [clientId, reloadKey, retryKey]);

  const loadMore = useCallback(async () => {
    if (state.kind !== "ready") return;
    setLoadingMore(true);
    try {
      const next = state.page + 1;
      const result = await api<Paginated<ActivityEntry>>(
        `/clients/${clientId}/history?page=${next}&limit=${PAGE_SIZE}`,
      );
      setState({
        kind: "ready",
        entries: [...state.entries, ...result.data],
        total: result.total,
        page: next,
      });
    } catch {
      // Keep what is shown; the button stays available to try again.
    } finally {
      setLoadingMore(false);
    }
  }, [clientId, state]);

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex gap-3">
            <Skeleton className="size-7 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="py-6 text-center">
        <p className="mb-3 text-sm text-muted-foreground">{state.message}</p>
        <Button variant="outline" size="sm" onClick={() => setRetryKey((key) => key + 1)}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  if (state.entries.length === 0) {
    return (
      <div className="py-6 text-center">
        <History className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Aucune activité pour le moment.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ActivityTimeline entries={state.entries} />
      {state.entries.length < state.total && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />}
          Voir plus
        </Button>
      )}
    </div>
  );
}
