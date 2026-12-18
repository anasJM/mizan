"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, Plus, RefreshCw } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { deadlineState, formatDay } from "@/lib/format";
import type { CaseListItem, Client, Paginated } from "@/lib/types";

// A client rarely has more; past this, the card says so and /dossiers has the rest.
const LIMIT = 100;

type CasesState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; cases: CaseListItem[]; total: number };

const isOngoing = (kase: CaseListItem) => kase.status !== "CLOSED" && kase.status !== "ARCHIVED";

/**
 * The "Dossiers" card of a client page: the client's cases the user can access (all for an
 * admin), ongoing ones first. Admins and lawyers open a new case here, client preset,
 * unless the client is archived.
 */
export function ClientCases({ client }: { client: Client }) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const [state, setState] = useState<CasesState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const canCreate = user.role !== "ASSISTANT" && client.status === "ACTIVE";

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<CaseListItem>>(`/cases?client=${client.id}&status=ALL&limit=${LIMIT}`, {
      signal: controller.signal,
    })
      .then((result) => {
        // Ongoing first; the API order (last updated first) is kept within each group.
        const cases = [...result.data.filter(isOngoing), ...result.data.filter((kase) => !isOngoing(kase))];
        setState({ kind: "ready", cases, total: result.total });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [client.id, retryKey]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dossiers</CardTitle>
        {canCreate && (
          <CardAction>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus data-icon="inline-start" aria-hidden="true" />
              Nouveau dossier
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {state.kind === "loading" && (
          <div className="flex flex-col gap-3" aria-busy="true">
            {Array.from({ length: 2 }, (_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        )}

        {state.kind === "error" && (
          <div className="py-6 text-center">
            <p className="mb-3 text-sm text-muted-foreground">{state.message}</p>
            <Button variant="outline" size="sm" onClick={() => setRetryKey((key) => key + 1)}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Réessayer
            </Button>
          </div>
        )}

        {state.kind === "ready" && state.cases.length === 0 && (
          <div className="py-6 text-center">
            <FolderOpen className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              {user.role === "ADMIN"
                ? "Aucun dossier pour ce client."
                : "Aucun dossier de ce client ne vous est assigné."}
            </p>
          </div>
        )}

        {state.kind === "ready" && state.cases.length > 0 && (
          <>
            <ul className="divide-y">
              {state.cases.map((kase) => (
                <li key={kase.id}>
                  <Link
                    href={`/dossiers/${kase.id}`}
                    className="-mx-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-2 py-3 hover:bg-muted/50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm">
                        <span className="font-medium">{kase.reference}</span>
                        <span className="text-muted-foreground"> · </span>
                        <span dir="auto">{kase.title}</span>
                      </p>
                      <NextDeadline kase={kase} />
                    </div>
                    <CaseStatusBadge status={kase.status} />
                  </Link>
                </li>
              ))}
            </ul>
            {state.total > state.cases.length && (
              <p className="mt-2 text-xs text-muted-foreground">
                {state.cases.length} dossiers affichés sur {state.total}.
              </p>
            )}
          </>
        )}
      </CardContent>

      {canCreate && (
        <CaseFormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          kase={null}
          presetClient={{ id: client.id, displayName: client.displayName }}
          onSaved={(saved) => router.push(`/dossiers/${saved.id}`)}
        />
      )}
    </Card>
  );
}

/** "Prochaine échéance : 24 déc. 2026", red when overdue, amber within 7 days. */
function NextDeadline({ kase }: { kase: CaseListItem }) {
  const next = kase.nextDeadline;
  if (!next) return null;
  const state = deadlineState(next);
  const color = state === "overdue" ? "text-destructive" : state === "soon" ? "text-warning" : "text-muted-foreground";
  return (
    <p className={`text-xs ${color}`}>
      Prochaine échéance : {formatDay(next.dueDate)}
      {kase.overdueCount > 0 && ` · ${kase.overdueCount} en retard`}
    </p>
  );
}
