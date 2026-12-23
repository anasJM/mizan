"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Dashboard, DashboardPeriod } from "@/lib/types";

const POLL_INTERVAL_MS = 5_000;
/** 36 × 5 s = 3 minutes of visible polling. */
const POLL_MAX_TRIES = 36;

/**
 * GET /dashboard for a period. The figures on screen stay there while others load, so `data.period`
 * can be the previous one for a moment: write labels from it, not from the period just chosen.
 */
export function useDashboard(period: DashboardPeriod) {
  const [data, setData] = useState<Dashboard | null>(null);
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  // `quietFor`: a refresh of that period, whose failure isn't worth a message (nothing is lost).
  const [request, setRequest] = useState<{ version: number; quietFor: DashboardPeriod | null }>({
    version: 0,
    quietFor: null,
  });
  const key = `${period} ${request.version}`;
  const quiet = request.quietFor === period;

  useEffect(() => {
    const controller = new AbortController();
    api<Dashboard>(`/dashboard?period=${period}`, { signal: controller.signal })
      .then((next) => {
        setData(next);
        setFailure(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || quiet) return;
        setFailure({ key, message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      });
    return () => controller.abort();
  }, [period, key, quiet]);

  const refresh = useCallback(
    () => setRequest(({ version }) => ({ version: version + 1, quietFor: period })),
    [period],
  );
  const retry = useCallback(() => setRequest(({ version }) => ({ version: version + 1, quietFor: null })), []);

  // While the AI reads a document, refresh every 5 s. Paused while the tab is hidden; stops after
  // ~3 minutes. Same pattern as DocumentsView.
  const analysing = (data?.pendingDocuments.total ?? 0) > 0;
  useEffect(() => {
    if (!analysing) return;
    let tries = 0;
    const timer = setInterval(() => {
      if (window.document.hidden) return;
      tries += 1;
      if (tries > POLL_MAX_TRIES) clearInterval(timer);
      else refresh();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [analysing, refresh]);

  const error = failure?.key === key ? failure.message : null;
  return {
    data,
    error,
    /** Another period is loading: what is on screen is about to change. */
    changing: data !== null && data.period !== period && !error,
    refresh,
    retry,
  };
}
