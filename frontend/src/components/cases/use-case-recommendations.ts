"use client";

import { useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { CaseRecommendations } from "@/lib/types";

export type RecommendationsState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: CaseRecommendations };

const IDLE: RecommendationsState = { kind: "idle" };

/**
 * The "Analyse IA" of one case. Call it from the case page, not from the tab: a hidden tab is
 * removed from the page, and the result (not stored anywhere) would be lost with it.
 * The request isn't cancelled when the user looks elsewhere: the AI call is already paid for.
 */
export function useCaseRecommendations(caseId: string) {
  const [current, setCurrent] = useState<{ caseId: string; state: RecommendationsState }>({ caseId, state: IDLE });
  const lastRun = useRef(0);

  async function run() {
    const runId = ++lastRun.current;
    // A late answer never replaces a newer run, nor shows on another case.
    const finish = (state: RecommendationsState) => {
      if (runId === lastRun.current) setCurrent({ caseId, state });
    };
    setCurrent({ caseId, state: { kind: "loading" } });
    try {
      const result = await api<CaseRecommendations>(`/cases/${caseId}/recommendations`, { method: "POST" });
      finish({ kind: "ready", result });
    } catch (error) {
      finish({
        kind: "error",
        message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
      });
    }
  }

  return { state: current.caseId === caseId ? current.state : IDLE, run: () => void run() };
}
