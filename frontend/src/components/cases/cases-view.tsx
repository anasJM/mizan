"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, Plus, RefreshCw, Search } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { BidiText } from "@/components/bidi-text";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { FilterChip } from "@/components/filter-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { LIST_TABLE, MAIN_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { deadlineState, formatDay } from "@/lib/format";
import { CASE_STATUS_LABELS, CASE_STATUSES, CASE_TYPE_LABELS, CASE_TYPES } from "@/lib/labels";
import type { CaseListItem, CaseStatus, Paginated } from "@/lib/types";
import { dayParam, idParam, oneOf, useFilterParams } from "@/lib/use-filter-params";

const PAGE_SIZE = 20;
// One entry per column, the most useful ones on the narrowest screens: title, next deadline and
// status, then the reference (1280 px), then the client and lawyers (1400 px, in rem so that
// Tailwind sorts it after its own breakpoints). What a column would
// show is written under the title until there is room for it.
const REFERENCE_CELL = "hidden pl-4 xl:table-cell xl:w-34";
const TITLE_CELL = `px-4 xl:px-2 ${MAIN_CELL}`;
const CLIENT_CELL = "hidden min-[87.5rem]:table-cell min-[87.5rem]:w-72";
const STATUS_CELL = "hidden md:table-cell md:w-42";
const NEXT_CELL = "hidden pr-4 md:table-cell md:w-50";
const COLUMN_CLASSES = [REFERENCE_CELL, TITLE_CELL, CLIENT_CELL, STATUS_CELL, NEXT_CELL];
const COLUMNS = COLUMN_CLASSES.length;

type StatusFilter = CaseStatus | "ONGOING" | "ALL";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "ONGOING", label: "Dossiers en cours" },
  ...CASE_STATUSES.map((status) => ({ value: status, label: CASE_STATUS_LABELS[status] })),
  { value: "ALL", label: "Tous les dossiers" },
];
const STATUS_VALUES = STATUS_FILTERS.map(({ value }) => value);

const DEFAULT_STATUS: StatusFilter = "ONGOING";
const ALL_TYPES = "ALL";

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<CaseListItem> };

/**
 * /dossiers: the cases the user can see (all for an admin), with search and filters. Status and type
 * have a menu; the lawyer, overdue and opening-date filters come from the dashboard's links and show
 * as chips to remove.
 */
export function CasesView() {
  const router = useRouter();
  const { user } = useCurrentUser();
  const canCreate = user.role === "ADMIN" || user.role === "LAWYER";
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useFilterParams();
  const status = oneOf(filters.get("status"), STATUS_VALUES) ?? DEFAULT_STATUS;
  const type = oneOf(filters.get("type"), CASE_TYPES);
  const lawyer = idParam(filters.get("lawyer"));
  const overdue = filters.get("overdue") === "1";
  const openedFrom = dayParam(filters.get("openedFrom"));
  const openedTo = dayParam(filters.get("openedTo"));
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  // Search 300 ms after the last keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), status });
  if (query) params.set("q", query);
  if (type) params.set("type", type);
  if (lawyer) params.set("lawyer", lawyer);
  if (overdue) params.set("overdue", "1");
  if (openedFrom) params.set("openedFrom", openedFrom);
  if (openedTo) params.set("openedTo", openedTo);
  // The page belongs to these filters: other ones, from a menu or a link, start again at page 1.
  const filterKey = params.toString();
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ filterKey, page: next });

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<CaseListItem>>(`/cases?${filterKey}&page=${page}`, { signal: controller.signal })
      .then((result) => setState({ kind: "ready", result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [page, filterKey, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  // Their single cell spans the hidden columns too, which a fixed table would make room for.
  const noRows = state.kind === "error" || (state.kind === "ready" && state.result.data.length === 0);
  const filtered =
    query !== "" || status !== DEFAULT_STATUS || overdue || Boolean(type || lawyer || openedFrom || openedTo);
  // Every row has this lawyer: the first one gives the name.
  const lawyerName =
    state.kind === "ready" ? state.result.data[0]?.assignedLawyers.find(({ id }) => id === lawyer)?.name : undefined;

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
            onValueChange={(value) => setFilters({ status: value === DEFAULT_STATUS ? null : value })}
          >
            <SelectTrigger aria-label="Filtrer par statut" className="min-w-0 flex-1 sm:w-52 sm:flex-none">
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
          <Select
            value={type ?? ALL_TYPES}
            onValueChange={(value) => setFilters({ type: value === ALL_TYPES ? null : value })}
          >
            <SelectTrigger aria-label="Filtrer par type" className="min-w-0 flex-1 sm:w-40 sm:flex-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_TYPES}>Tous types</SelectItem>
              {CASE_TYPES.map((value) => (
                <SelectItem key={value} value={value}>
                  {CASE_TYPE_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(overdue || lawyer || openedFrom || openedTo) && (
            // Their own line on a phone, so they don't squeeze the menus.
            <div className="flex w-full flex-wrap gap-2 sm:contents">
              {overdue && (
                <FilterChip removeLabel="Retirer le filtre des échéances en retard" onRemove={() => setFilters({ overdue: null })}>
                  Échéance en retard
                </FilterChip>
              )}
              {lawyer && (
                <FilterChip removeLabel="Retirer le filtre par avocat" onRemove={() => setFilters({ lawyer: null })}>
                  Avocat : {lawyerName ?? "sélectionné"}
                </FilterChip>
              )}
              {(openedFrom || openedTo) && (
                <FilterChip
                  removeLabel="Retirer le filtre par date d'ouverture"
                  onRemove={() => setFilters({ openedFrom: null, openedTo: null })}
                >
                  {openedLabel(openedFrom, openedTo)}
                </FilterChip>
              )}
            </div>
          )}
        </div>
        {canCreate && (
          <Button className="w-full sm:w-auto" onClick={() => setDialogOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nouveau dossier
          </Button>
        )}
      </div>

      <div className="rounded-lg border bg-card">
        <Table className={noRows ? undefined : LIST_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead className={REFERENCE_CELL}>Référence</TableHead>
              <TableHead className={TITLE_CELL}>Intitulé</TableHead>
              <TableHead className={CLIENT_CELL}>Client et avocats</TableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <TableHead className={NEXT_CELL}>Prochaine échéance</TableHead>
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
                  <TableCell className={`text-muted-foreground ${REFERENCE_CELL}`}>{kase.reference}</TableCell>
                  <TableCell className={TITLE_CELL}>
                    <Link
                      href={`/dossiers/${kase.id}`}
                      className="font-medium hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <span className="md:hidden">
                        <BidiText>{kase.title}</BidiText>
                      </span>
                      <BidiText truncate className="hidden md:block">
                        {kase.title}
                      </BidiText>
                    </Link>
                    <div className="text-xs text-muted-foreground md:flex min-[87.5rem]:hidden">
                      <span className="shrink-0 whitespace-pre xl:hidden">{kase.reference} · </span>
                      <span className="md:hidden">
                        <BidiText>{kase.client?.displayName ?? "—"}</BidiText>
                      </span>
                      <BidiText truncate className="hidden md:block">
                        {kase.client?.displayName ?? "—"}
                      </BidiText>
                    </div>
                    <BidiText truncate className="hidden text-xs text-muted-foreground min-[87.5rem]:block">
                      {kase.court ?? CASE_TYPE_LABELS[kase.type]}
                    </BidiText>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:hidden">
                      <CaseStatusBadge status={kase.status} />
                      {kase.nextDeadline && <NextDeadline kase={kase} />}
                    </div>
                  </TableCell>
                  <TableCell className={CLIENT_CELL}>
                    <BidiText truncate>{kase.client?.displayName ?? "—"}</BidiText>
                    <BidiText truncate className="text-xs text-muted-foreground">
                      {kase.assignedLawyers.map((lawyer) => lawyer.name).join(", ") || "Aucun avocat"}
                    </BidiText>
                  </TableCell>
                  <TableCell className={STATUS_CELL}>
                    <CaseStatusBadge status={kase.status} />
                  </TableCell>
                  <TableCell className={NEXT_CELL}>
                    <NextDeadline kase={kase} />
                  </TableCell>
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

function openedLabel(from: string | null, to: string | null): string {
  if (from && to) return `Ouverts du ${formatDay(from)} au ${formatDay(to)}`;
  return from ? `Ouverts depuis le ${formatDay(from)}` : `Ouverts jusqu'au ${formatDay(to ?? "")}`;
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
      <p className="text-xs text-muted-foreground md:hidden">
        <BidiText>{next.title}</BidiText>
      </p>
      <BidiText truncate className="hidden text-xs text-muted-foreground md:block">
        {next.title}
      </BidiText>
    </div>
  );
}
