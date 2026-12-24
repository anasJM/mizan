"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { Dashboard, DashboardPeriod } from "@/lib/types";

const POLL_INTERVAL_MS = 5_000;
/** 36 × 5 s = 3 minutes of visible polling. */
const POLL_MAX_TRIES = 36;

type Early = { period: DashboardPeriod; answer: Promise<Dashboard> };
let early: Early | null = null;

/**
 * Asks for the dashboard while the page still waits for the signed-in user (GET /auth/me): the two
 * used to follow each other. Used once, by the first `useDashboard` for this period.
 */
export function preloadDashboard(period: DashboardPeriod): void {
  if (early) return;
  const started: Early = { period, answer: api<Dashboard>(`/dashboard?period=${period}`) };
  early = started;
  // Failed before anyone needed it: the page asks again, and shows its own message.
  started.answer.catch(() => {
    if (early === started) early = null;
  });
}

function takeEarly(period: DashboardPeriod): Promise<Dashboard> | null {
  const found = early;
  early = null;
  return found?.period === period ? found.answer : null;
}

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
    (takeEarly(period) ?? api<Dashboard>(`/dashboard?period=${period}`, { signal: controller.signal }))
      .then((next) => {
        if (controller.signal.aborted) return;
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
