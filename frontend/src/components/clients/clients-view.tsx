"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Contact, Plus, RefreshCw, Search } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LIST_TABLE,
  MAIN_CELL,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { CLIENT_STATUS_LABELS, CLIENT_TYPE_LABELS, CLIENT_TYPES } from "@/lib/labels";
import type { Client, ClientType, Paginated } from "@/lib/types";

const PAGE_SIZE = 20;

type StatusFilter = "ACTIVE" | "ARCHIVED" | "ALL";
type TypeFilter = ClientType | "ALL";

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  ACTIVE: "Clients actifs",
  ARCHIVED: "Clients archivés",
  ALL: "Tous les clients",
};

// One entry per column. The type is under the name until it has its own column (1280 px), and so is
// the city on a phone; the last update comes last (1400 px).
const NAME_CELL = `pl-4 ${MAIN_CELL}`;
const TYPE_CELL = "hidden xl:table-cell xl:w-38";
const CONTACT_CELL = "hidden md:table-cell md:w-56";
const CITY_CELL = "hidden md:table-cell md:w-32";
const STATUS_CELL = "pr-4 md:w-26 min-[87.5rem]:pr-2";
const UPDATED_CELL = "hidden pr-4 min-[87.5rem]:table-cell min-[87.5rem]:w-30";
const COLUMN_CLASSES = [NAME_CELL, TYPE_CELL, CONTACT_CELL, CITY_CELL, STATUS_CELL, UPDATED_CELL];
const COLUMNS = COLUMN_CLASSES.length;

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<Client> };

/** /clients: shared client list with search, filters and creation. */
export function ClientsView() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ACTIVE");
  const [type, setType] = useState<TypeFilter>("ALL");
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
    if (type !== "ALL") params.set("type", type);
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<Client>>(`/clients?${params}`, { signal: controller.signal })
      .then((result) => setState({ kind: "ready", result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [page, query, status, type, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  // Their single cell spans the hidden columns too, which a fixed table would make room for.
  const noRows = state.kind === "error" || (state.kind === "ready" && state.result.data.length === 0);
  const filtered = query !== "" || type !== "ALL" || status !== "ACTIVE";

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
              placeholder="Nom, CIN, ICE, email, téléphone…"
              aria-label="Rechercher un client"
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
            <SelectTrigger aria-label="Filtrer par statut" className="min-w-0 flex-1 sm:w-44 sm:flex-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_FILTER_LABELS) as StatusFilter[]).map((value) => (
                <SelectItem key={value} value={value}>
                  {STATUS_FILTER_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={type}
            onValueChange={(value) => {
              setType(value as TypeFilter);
              setPage(1);
            }}
          >
            <SelectTrigger aria-label="Filtrer par type" className="min-w-0 flex-1 sm:w-44 sm:flex-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Tous les types</SelectItem>
              {CLIENT_TYPES.map((value) => (
                <SelectItem key={value} value={value}>
                  {CLIENT_TYPE_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => setDialogOpen(true)}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nouveau client
        </Button>
      </div>

      <div className="rounded-lg border bg-card">
        <Table className={noRows ? undefined : LIST_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead className={NAME_CELL}>Nom</TableHead>
              <TableHead className={TYPE_CELL}>Type</TableHead>
              <TableHead className={CONTACT_CELL}>Contact</TableHead>
              <TableHead className={CITY_CELL}>Ville</TableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <TableHead className={UPDATED_CELL}>Mis à jour</TableHead>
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
                  <Contact className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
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
                    onClick={() => router.push(`/clients/${client.id}`)}
                  >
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
                          {client.phone && <span className="text-xs text-muted-foreground">{client.phone}</span>}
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

      {state.kind === "ready" && state.result.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} sur {Math.ceil(state.result.total / PAGE_SIZE)} · {state.result.total} clients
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

      <ClientFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        client={null}
        onSaved={(client) => router.push(`/clients/${client.id}`)}
      />
    </div>
  );
}
