"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderOpen, Plus, RefreshCw } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { BidiText } from "@/components/bidi-text";
import { SelectAllCheckbox, useSelection } from "@/components/bulk-actions";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { CasesBulkBar } from "@/components/cases/cases-bulk-bar";
import { ListPagination, ListSearch, ListSummary, SortableHead } from "@/components/data-list";
import { IconDisc } from "@/components/empty-state";
import { FilterChip } from "@/components/filter-chip";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { LIST_SURFACE, LIST_TABLE, MAIN_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { deadlineState, formatDay } from "@/lib/format";
import { CASE_STATUS_LABELS, CASE_STATUSES, CASE_TYPE_LABELS, CASE_TYPES } from "@/lib/labels";
import type { CaseListItem, CaseStatus, Paginated } from "@/lib/types";
import { dayParam, idParam, oneOf } from "@/lib/use-filter-params";
import { useListParams, type Sort } from "@/lib/use-list-params";

const PAGE_SIZE = 20;
// One entry per column, the most useful ones on the narrowest screens: title, next deadline and
// status, then the reference (1280 px), then the client and lawyers (1400 px, in rem so that
// Tailwind sorts it after its own breakpoints). What a column would
// show is written under the title until there is room for it.
const SELECT_CELL = "hidden pl-4 md:table-cell md:w-11";
const REFERENCE_CELL = "hidden xl:table-cell xl:w-34";
const TITLE_CELL = `px-4 md:px-2 ${MAIN_CELL}`;
const CLIENT_CELL = "hidden min-[87.5rem]:table-cell min-[87.5rem]:w-72";
const STATUS_CELL = "hidden md:table-cell md:w-42";
const NEXT_CELL = "hidden pr-4 md:table-cell md:w-50";

const SORTS = ["reference", "title", "client", "nextDeadline"] as const;
type CaseSort = (typeof SORTS)[number];
const SORT_OPTIONS: { value: Sort<CaseSort>; label: string }[] = [
  { value: "nextDeadline", label: "Échéance la plus proche" },
  { value: "title", label: "Intitulé (A à Z)" },
  { value: "-title", label: "Intitulé (Z à A)" },
  { value: "client", label: "Client (A à Z)" },
  { value: "-client", label: "Client (Z à A)" },
  { value: "-reference", label: "Référence la plus récente" },
  { value: "reference", label: "Référence la plus ancienne" },
  { value: "-nextDeadline", label: "Échéance la plus lointaine" },
];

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
  // Creating, changing the status and archiving: not for assistants (CasePolicy checks it again).
  const canManage = user.role === "ADMIN" || user.role === "LAWYER";
  const { filters, setFilters, search, setSearch, query, page, setPage, sort, setSort } = useListParams({ sorts: SORTS });
  const status = oneOf(filters.get("status"), STATUS_VALUES) ?? DEFAULT_STATUS;
  const type = oneOf(filters.get("type"), CASE_TYPES);
  const lawyer = idParam(filters.get("lawyer"));
  const overdue = filters.get("overdue") === "1";
  const openedFrom = dayParam(filters.get("openedFrom"));
  const openedTo = dayParam(filters.get("openedTo"));
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const params = new URLSearchParams({ limit: String(PAGE_SIZE), status });
  if (query) params.set("q", query);
  if (sort) params.set("sort", sort);
  if (type) params.set("type", type);
  if (lawyer) params.set("lawyer", lawyer);
  if (overdue) params.set("overdue", "1");
  if (openedFrom) params.set("openedFrom", openedFrom);
  if (openedTo) params.set("openedTo", openedTo);
  params.set("page", String(page));
  const listQuery = params.toString();

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<CaseListItem>>(`/cases?${listQuery}`, { signal: controller.signal })
      .then((result) => setState({ kind: "ready", result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [listQuery, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  const rows = state.kind === "ready" ? state.result.data : [];
  const { selected, toggle, toggleAll, clear } = useSelection(listQuery, rows);
  const columnClasses = [...(canManage ? [SELECT_CELL] : []), REFERENCE_CELL, TITLE_CELL, CLIENT_CELL, STATUS_CELL, NEXT_CELL];
  // Their single cell spans the hidden columns too, which a fixed table would make room for.
  const noRows = state.kind === "error" || (state.kind === "ready" && state.result.data.length === 0);
  const filtered =
    query !== "" || status !== DEFAULT_STATUS || overdue || Boolean(type || lawyer || openedFrom || openedTo);
  // Every row has this lawyer: the first one gives the name.
  const lawyerName =
    state.kind === "ready" ? state.result.data[0]?.assignedLawyers.find(({ id }) => id === lawyer)?.name : undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Dossiers">
        {canManage && (
          <Button onClick={() => setDialogOpen(true)}>
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nouveau dossier
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <ListSearch
          value={search}
          onChange={setSearch}
          label="Rechercher un dossier"
          placeholder="Référence, intitulé, juridiction…"
        />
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

      {selected.length > 0 ? (
        <CasesBulkBar
          selected={selected}
          onClear={clear}
          onDone={() => {
            clear();
            reload();
          }}
        />
      ) : (
        <ListSummary
          total={state.kind === "ready" ? state.result.total : state.kind === "loading" ? null : undefined}
          noun={{ one: "dossier", many: "dossiers" }}
          sort={sort}
          onSort={setSort}
          sortOptions={SORT_OPTIONS}
          defaultLabel="Dernière modification"
        />
      )}

      <div className={LIST_SURFACE}>
        <Table className={noRows ? undefined : LIST_TABLE}>
          <TableHeader>
            <TableRow>
              {canManage && (
                <TableHead className={SELECT_CELL}>
                  <SelectAllCheckbox selected={selected.length} total={rows.length} onChange={toggleAll} />
                </TableHead>
              )}
              <SortableHead field="reference" sort={sort} onSort={setSort} className={REFERENCE_CELL}>
                Référence
              </SortableHead>
              <SortableHead field="title" sort={sort} onSort={setSort} className={TITLE_CELL}>
                Intitulé
              </SortableHead>
              <SortableHead field="client" sort={sort} onSort={setSort} className={CLIENT_CELL}>
                Client et avocats
              </SortableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <SortableHead field="nextDeadline" sort={sort} onSort={setSort} className={NEXT_CELL}>
                Prochaine échéance
              </SortableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.kind === "loading" &&
              Array.from({ length: 5 }, (_, index) => (
                <TableRow key={index}>
                  {columnClasses.map((className, cell) => (
                    <TableCell key={cell} className={className}>
                      <Skeleton className="h-4 w-full max-w-32" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {state.kind === "error" && (
              <TableRow>
                <TableCell colSpan={columnClasses.length} className="py-12 text-center whitespace-normal">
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
                <TableCell colSpan={columnClasses.length} className="py-12 text-center whitespace-normal">
                  <IconDisc className="mx-auto mb-3">
                    <FolderOpen />
                  </IconDisc>
                  <p className="text-sm text-muted-foreground">
                    {filtered
                      ? "Aucun dossier ne correspond à ces critères."
                      : canManage
                        ? "Aucun dossier en cours. Créez le premier avec « Nouveau dossier »."
                        : "Aucun dossier ne vous est assigné pour le moment."}
                  </p>
                </TableCell>
              </TableRow>
            )}

            {state.kind === "ready" &&
              state.result.data.map((kase) => (
                <TableRow
                  key={kase.id}
                  className="cursor-pointer"
                  data-state={selected.includes(kase) ? "selected" : undefined}
                  onClick={() => router.push(`/dossiers/${kase.id}`)}
                >
                  {canManage && (
                    <TableCell className={`cursor-default ${SELECT_CELL}`} onClick={(event) => event.stopPropagation()}>
                      <Checkbox
                        aria-label={`Sélectionner ${kase.reference}`}
                        checked={selected.includes(kase)}
                        onCheckedChange={() => toggle(kase.id)}
                      />
                    </TableCell>
                  )}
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

      {state.kind === "ready" && (
        <ListPagination page={page} pageSize={PAGE_SIZE} total={state.result.total} onPage={setPage} />
      )}

      {canManage && (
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
