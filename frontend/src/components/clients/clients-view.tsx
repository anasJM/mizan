"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Contact, Plus, RefreshCw } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { SelectAllCheckbox, useSelection } from "@/components/bulk-actions";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { ClientsBulkBar } from "@/components/clients/clients-bulk-bar";
import { ListPagination, ListSearch, ListSummary, SortableHead } from "@/components/data-list";
import { IconDisc } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LIST_SURFACE,
  LIST_TABLE,
  MAIN_CELL,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPhone } from "@/lib/phone";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { CLIENT_STATUS_LABELS, CLIENT_TYPE_LABELS, CLIENT_TYPES } from "@/lib/labels";
import type { Client, Paginated } from "@/lib/types";
import { oneOf } from "@/lib/use-filter-params";
import { useListParams, type Sort } from "@/lib/use-list-params";

const PAGE_SIZE = 20;

type StatusFilter = "ACTIVE" | "ARCHIVED" | "ALL";
const DEFAULT_STATUS: StatusFilter = "ACTIVE";
const ALL_TYPES = "ALL";

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  ACTIVE: "Clients actifs",
  ARCHIVED: "Clients archivés",
  ALL: "Tous les clients",
};
const STATUS_FILTERS = Object.keys(STATUS_FILTER_LABELS) as StatusFilter[];

// One entry per column. The type is under the name until it has its own column (1280 px), and so is
// the city on a phone; the last update comes last (1400 px).
const SELECT_CELL = "hidden pl-4 md:table-cell md:w-11";
const NAME_CELL = `pl-4 md:pl-2 ${MAIN_CELL}`;
const TYPE_CELL = "hidden xl:table-cell xl:w-38";
const CONTACT_CELL = "hidden md:table-cell md:w-52";
const CITY_CELL = "hidden md:table-cell md:w-32";
const STATUS_CELL = "pr-4 md:w-26 min-[87.5rem]:pr-2";
const UPDATED_CELL = "hidden pr-4 min-[87.5rem]:table-cell min-[87.5rem]:w-30";
const COLUMN_CLASSES = [SELECT_CELL, NAME_CELL, TYPE_CELL, CONTACT_CELL, CITY_CELL, STATUS_CELL, UPDATED_CELL];
const COLUMNS = COLUMN_CLASSES.length;

const SORTS = ["name", "city", "updatedAt"] as const;
type ClientSort = (typeof SORTS)[number];
const SORT_OPTIONS: { value: Sort<ClientSort>; label: string }[] = [
  { value: "name", label: "Nom (A à Z)" },
  { value: "-name", label: "Nom (Z à A)" },
  { value: "city", label: "Ville (A à Z)" },
  { value: "-city", label: "Ville (Z à A)" },
  { value: "updatedAt", label: "Modification la plus ancienne" },
];

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<Client> };

/** /clients: shared client list with search, filters and creation. */
export function ClientsView() {
  const router = useRouter();
  const { filters, setFilters, search, setSearch, query, page, setPage, sort, setSort } = useListParams({ sorts: SORTS });
  const status = oneOf(filters.get("status"), STATUS_FILTERS) ?? DEFAULT_STATUS;
  const type = oneOf(filters.get("type"), CLIENT_TYPES);
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);

  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), status });
  if (query) params.set("q", query);
  if (sort) params.set("sort", sort);
  if (type) params.set("type", type);
  const listQuery = params.toString();

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<Client>>(`/clients?${listQuery}`, { signal: controller.signal })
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

  const reload = () => setReloadKey((key) => key + 1);
  // Their single cell spans the hidden columns too, which a fixed table would make room for.
  const noRows = state.kind === "error" || (state.kind === "ready" && state.result.data.length === 0);
  const filtered = query !== "" || type !== null || status !== DEFAULT_STATUS;
  const rows = state.kind === "ready" ? state.result.data : [];
  const { selected, toggle, toggleAll, clear } = useSelection(listQuery, rows);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Clients">
        <Button onClick={() => setDialogOpen(true)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nouveau client
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <ListSearch
          value={search}
          onChange={setSearch}
          label="Rechercher un client"
          placeholder="Nom, CIN, ICE, email, téléphone…"
        />
        <Select
          value={status}
          onValueChange={(value) => setFilters({ status: value === DEFAULT_STATUS ? null : value })}
        >
          <SelectTrigger aria-label="Filtrer par statut" className="min-w-0 flex-1 sm:w-44 sm:flex-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_FILTERS.map((value) => (
              <SelectItem key={value} value={value}>
                {STATUS_FILTER_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={type ?? ALL_TYPES}
          onValueChange={(value) => setFilters({ type: value === ALL_TYPES ? null : value })}
        >
          <SelectTrigger aria-label="Filtrer par type" className="min-w-0 flex-1 sm:w-44 sm:flex-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TYPES}>Tous les types</SelectItem>
            {CLIENT_TYPES.map((value) => (
              <SelectItem key={value} value={value}>
                {CLIENT_TYPE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selected.length > 0 ? (
        <ClientsBulkBar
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
          noun={{ one: "client", many: "clients" }}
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
              <TableHead className={SELECT_CELL}>
                <SelectAllCheckbox selected={selected.length} total={rows.length} onChange={toggleAll} />
              </TableHead>
              <SortableHead field="name" sort={sort} onSort={setSort} className={NAME_CELL}>
                Nom
              </SortableHead>
              <TableHead className={TYPE_CELL}>Type</TableHead>
              <TableHead className={CONTACT_CELL}>Contact</TableHead>
              <SortableHead field="city" sort={sort} onSort={setSort} className={CITY_CELL}>
                Ville
              </SortableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <SortableHead field="updatedAt" defaultSort="-updatedAt" sort={sort} onSort={setSort} className={UPDATED_CELL}>
                Mis à jour
              </SortableHead>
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
                  <IconDisc className="mx-auto mb-3">
                    <Contact />
                  </IconDisc>
                  <p className="text-sm text-muted-foreground">
                    {filtered
                      ? "Aucun client ne correspond à ces critères."
                      : "Aucun client pour le moment. Créez le premier avec « Nouveau client »."}
                  </p>
                </TableCell>
              </TableRow>
            )}

            {state.kind === "ready" &&
              state.result.data.map((client) => {
                const representative = [client.firstName, client.lastName].filter(Boolean).join(" ");
                const subtitle = client.type === "COMPANY" ? representative : client.cin;
                return (
                  <TableRow
                    key={client.id}
                    className="cursor-pointer"
                    data-state={selected.includes(client) ? "selected" : undefined}
                    onClick={() => router.push(`/clients/${client.id}`)}
                  >
                    <TableCell className={`cursor-default ${SELECT_CELL}`} onClick={(event) => event.stopPropagation()}>
                      <Checkbox
                        aria-label={`Sélectionner ${client.displayName}`}
                        checked={selected.includes(client)}
                        onCheckedChange={() => toggle(client.id)}
                      />
                    </TableCell>
                    <TableCell className={NAME_CELL}>
                      <Link
                        href={`/clients/${client.id}`}
                        className="font-medium hover:underline"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <span className="md:hidden">
                          <BidiText>{client.displayName}</BidiText>
                        </span>
                        <BidiText truncate className="hidden md:block">
                          {client.displayName}
                        </BidiText>
                      </Link>
                      {subtitle && (
                        <BidiText truncate className="text-xs text-muted-foreground">
                          {subtitle}
                        </BidiText>
                      )}
                      <p className="text-xs text-muted-foreground xl:hidden">
                        {CLIENT_TYPE_LABELS[client.type]}
                        {client.city && (
                          <span className="md:hidden">
                            {" · "}
                            <BidiText>{client.city}</BidiText>
                          </span>
                        )}
                      </p>
                    </TableCell>
                    <TableCell className={TYPE_CELL}>{CLIENT_TYPE_LABELS[client.type]}</TableCell>
                    <TableCell className={CONTACT_CELL}>
                      {client.email || client.phone ? (
                        <div className="flex flex-col">
                          {client.email && <BidiText truncate>{client.email}</BidiText>}
                          {client.phone && <span className="text-xs text-muted-foreground">{formatPhone(client.phone)}</span>}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className={CITY_CELL}>
                      {client.city ? (
                        <BidiText truncate>{client.city}</BidiText>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className={STATUS_CELL}>
                      <Badge variant={client.status === "ACTIVE" ? "success" : "secondary"}>
                        {CLIENT_STATUS_LABELS[client.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className={`text-muted-foreground ${UPDATED_CELL}`}>{formatDate(client.updatedAt)}</TableCell>
                  </TableRow>
                );
              })}
          </TableBody>
        </Table>
      </div>

      {state.kind === "ready" && (
        <ListPagination page={page} pageSize={PAGE_SIZE} total={state.result.total} onPage={setPage} />
      )}

      <ClientFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        client={null}
        onSaved={(client) => router.push(`/clients/${client.id}`)}
      />
    </div>
  );
}
