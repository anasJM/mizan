"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, Plus, RefreshCw, Search } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { MAIN_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { deadlineState, formatDate, formatDay } from "@/lib/format";
import { CASE_STATUS_LABELS, CASE_STATUSES, CASE_TYPE_LABELS } from "@/lib/labels";
import type { CaseListItem, CaseStatus, Paginated } from "@/lib/types";

const PAGE_SIZE = 20;
// One entry per column. Narrower screens drop the least useful ones so the table fits; what a phone
// drops is written under the title instead.
const REFERENCE_CELL = "hidden pl-4 md:table-cell";
const TITLE_CELL = `px-4 md:px-2 ${MAIN_CELL}`;
const CLIENT_CELL = "hidden xl:table-cell";
const STATUS_CELL = "hidden md:table-cell";
const LAWYERS_CELL = "hidden 2xl:table-cell";
const UPDATED_CELL = "hidden 2xl:table-cell";
// "Prochaine échéance" is the last column shown below 2xl, so it gets the right padding there.
const NEXT_CELL = "hidden pr-4 md:table-cell 2xl:pr-2";
const COLUMN_CLASSES = [
  REFERENCE_CELL,
  TITLE_CELL,
  CLIENT_CELL,
  STATUS_CELL,
  LAWYERS_CELL,
  NEXT_CELL,
  `pr-4 ${UPDATED_CELL}`,
];
const COLUMNS = COLUMN_CLASSES.length;

type StatusFilter = CaseStatus | "ONGOING" | "ALL";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "ONGOING", label: "Dossiers en cours" },
  ...CASE_STATUSES.map((status) => ({ value: status, label: CASE_STATUS_LABELS[status] })),
  { value: "ALL", label: "Tous les dossiers" },
];

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<CaseListItem> };

/** /dossiers: the cases the user can see (all for an admin), with search and status filter. */
export function CasesView() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const canCreate = user.role === "ADMIN" || user.role === "LAWYER";
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ONGOING");
  const [page, setPage] = useState(1);
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Search 300 ms after the last keystroke, from page 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), status });
    if (query) params.set("q", query);
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<CaseListItem>>(`/cases?${params}`, { signal: controller.signal })
      .then((result) => setState({ kind: "ready", result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [page, query, status, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const filtered = query !== "" || status !== "ONGOING";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              dir="auto"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Référence, intitulé, juridiction…"
              aria-label="Rechercher un dossier"
              className="pl-8"
            />
          </div>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as StatusFilter);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filtrer par statut" className="w-full sm:w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((filter) => (
                <SelectItem key={filter.value} value={filter.value}>
                  {filter.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canCreate && (
          <Button className="w-full sm:w-auto" onClick={() => setDialogOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nouveau dossier
          </Button>
        )}
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={REFERENCE_CELL}>Référence</TableHead>
              <TableHead className={TITLE_CELL}>Intitulé</TableHead>
              <TableHead className={CLIENT_CELL}>Client</TableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <TableHead className={LAWYERS_CELL}>Avocats</TableHead>
              <TableHead className={NEXT_CELL}>Prochaine échéance</TableHead>
              <TableHead className={`pr-4 ${UPDATED_CELL}`}>Mis à jour</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.kind === "loading" &&
              Array.from({ length: 5 }, (_, index) => (
                <TableRow key={index}>
                  {COLUMN_CLASSES.map((className, cell) => (
                    <TableCell key={cell} className={className}>
                      <Skeleton className="h-4 w-full max-w-32" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {state.kind === "error" && (
              <TableRow>
                <TableCell colSpan={COLUMNS} className="py-12 text-center whitespace-normal">
                  <p className="mb-3 text-sm text-muted-foreground">{state.message}</p>
                  <Button variant="outline" size="sm" onClick={reload}>
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    Réessayer
                  </Button>
                </TableCell>
              </TableRow>
            )}

            {state.kind === "ready" && state.result.data.length === 0 && (
              <TableRow>
                <TableCell colSpan={COLUMNS} className="py-12 text-center whitespace-normal">
                  <FolderOpen className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm text-muted-foreground">
                    {filtered
                      ? "Aucun dossier ne correspond à ces critères."
                      : canCreate
                        ? "Aucun dossier en cours. Créez le premier avec « Nouveau dossier »."
                        : "Aucun dossier ne vous est assigné pour le moment."}
                  </p>
                </TableCell>
              </TableRow>
            )}

            {state.kind === "ready" &&
              state.result.data.map((kase) => (
                <TableRow key={kase.id} className="cursor-pointer" onClick={() => router.push(`/dossiers/${kase.id}`)}>
                  <TableCell className={REFERENCE_CELL}>
                    <Link
                      href={`/dossiers/${kase.id}`}
                      className="font-medium whitespace-nowrap hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {kase.reference}
                    </Link>
                  </TableCell>
                  <TableCell className={`${TITLE_CELL} md:max-w-44 xl:max-w-64`}>
                    <Link
                      href={`/dossiers/${kase.id}`}
                      className="font-medium md:hidden"
                      dir="auto"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {kase.title}
                    </Link>
                    <p className="hidden truncate md:block" dir="auto">
                      {kase.title}
                    </p>
                    <p className="hidden truncate text-xs text-muted-foreground xl:block" dir="auto">
                      {kase.court ?? CASE_TYPE_LABELS[kase.type]}
                    </p>
                    <p className="text-xs text-muted-foreground md:truncate xl:hidden">
                      <span className="md:hidden">{kase.reference} · </span>
                      <bdi>{kase.client?.displayName ?? "—"}</bdi>
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:hidden">
                      <CaseStatusBadge status={kase.status} />
                      {kase.nextDeadline && <NextDeadline kase={kase} />}
                    </div>
                  </TableCell>
                  <TableCell className={CLIENT_CELL} dir="auto">{kase.client?.displayName ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell className={STATUS_CELL}>
                    <CaseStatusBadge status={kase.status} />
                  </TableCell>
                  <TableCell className={`max-w-48 truncate ${LAWYERS_CELL}`}>
                    {kase.assignedLawyers.map((lawyer) => lawyer.name).join(", ") || (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className={`max-w-40 xl:max-w-48 ${NEXT_CELL}`}>
                    <NextDeadline kase={kase} />
                  </TableCell>
                  <TableCell className={`pr-4 text-muted-foreground ${UPDATED_CELL}`}>{formatDate(kase.updatedAt)}</TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      {state.kind === "ready" && state.result.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} sur {Math.ceil(state.result.total / PAGE_SIZE)} · {state.result.total} dossiers
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Précédent
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page * PAGE_SIZE >= state.result.total}
              onClick={() => setPage(page + 1)}
            >
              Suivant
            </Button>
          </div>
        </div>
      )}

      {canCreate && (
        <CaseFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          kase={null}
          onSaved={(saved) => router.push(`/dossiers/${saved.id}`)}
        />
      )}
    </div>
  );
}

const NEXT_DEADLINE_STYLES = {
  overdue: "text-destructive",
  soon: "text-warning",
  later: "",
  done: "",
} as const;

/** The earliest deadline still to do: red when overdue, amber within 7 days. */
function NextDeadline({ kase }: { kase: CaseListItem }) {
  const next = kase.nextDeadline;
  if (!next) return <span className="text-muted-foreground">—</span>;
  const state = deadlineState(next);
  // The next one is the oldest overdue; say when there are more.
  const moreOverdue = kase.overdueCount - (state === "overdue" ? 1 : 0);
  return (
    <div className="min-w-0">
      <p className={`whitespace-nowrap font-medium ${NEXT_DEADLINE_STYLES[state]}`}>
        {formatDay(next.dueDate)}
        {moreOverdue > 0 && <span className="text-xs text-destructive"> +{moreOverdue} en retard</span>}
      </p>
      <p className="text-xs text-muted-foreground md:truncate" dir="auto" title={next.title}>
        {next.title}
      </p>
    </div>
  );
}
