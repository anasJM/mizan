import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { CaseOverview } from "@/lib/types";

export type OverviewState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; overview: CaseOverview };

/**
 * What surrounds a case: next hearing, latest documents and activity, counts. Loaded again, quietly,
 * when `version` changes (something was added); a failed reload keeps what is on screen.
 */
export function useCaseOverview(caseId: string, version: string): OverviewState {
  const [loaded, setLoaded] = useState<{ caseId: string; state: OverviewState } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<CaseOverview>(`/cases/${caseId}/overview`, { signal: controller.signal })
      .then((overview) => setLoaded({ caseId, state: { kind: "ready", overview } }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ApiError ? error.message : "Une erreur est survenue.";
        setLoaded((current) =>
          current?.caseId === caseId && current.state.kind === "ready"
            ? current
            : { caseId, state: { kind: "error", message } },
        );
      });
    return () => controller.abort();
  }, [caseId, version]);

  return loaded?.caseId === caseId ? loaded.state : { kind: "loading" };
}
