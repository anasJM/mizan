"use client";

import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, RefreshCw, ShieldAlert, Users } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { BidiText } from "@/components/bidi-text";
import { ListPagination, ListSearch, ListSummary } from "@/components/data-list";
import { IconDisc } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ToggleActiveButton } from "@/components/users/toggle-active-button";
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { api, ApiError } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/labels";
import type { Paginated, User } from "@/lib/types";
import { useListParams } from "@/lib/use-list-params";

const PAGE_SIZE = 20;

// One entry per column. Narrower screens show the email under the name, and a phone the role too.
const NAME_CELL = `pl-4 ${MAIN_CELL}`;
const EMAIL_CELL = "hidden xl:table-cell xl:w-72";
const ROLE_CELL = "hidden md:table-cell md:w-36";
const STATUS_CELL = "hidden md:table-cell md:w-28";
const ACTIONS_CELL = "pr-4 md:w-28";
const COLUMN_CLASSES = [NAME_CELL, EMAIL_CELL, ROLE_CELL, STATUS_CELL, ACTIONS_CELL];
const COLUMNS = COLUMN_CLASSES.length;

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<User> };

/** /utilisateurs: admin-only list of accounts with create, edit, deactivate. */
export function UsersView() {
  const { user: currentUser } = useCurrentUser();
  const { search, setSearch, query, page, setPage } = useListParams();
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const isAdmin = currentUser.role === "ADMIN";

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (query) params.set("q", query);
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<User>>(`/users?${params}`, { signal: controller.signal })
      .then((result) => setState({ kind: "ready", result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [isAdmin, page, query, reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  // Their single cell spans the hidden columns too, which a fixed table would make room for.
  const noRows = state.kind === "error" || (state.kind === "ready" && state.result.data.length === 0);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center gap-2 surface py-16 text-center">
        <ShieldAlert className="size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-medium">Accès réservé aux administrateurs</h1>
      </div>
    );
  }

  function openCreate() {
    setEditing(null);
    setDialogOpen(true);
  }

  function openEdit(user: User) {
    setEditing(user);
    setDialogOpen(true);
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Utilisateurs">
        <Button onClick={openCreate}>
          <Plus data-icon="inline-start" aria-hidden="true" />
          Nouvel utilisateur
        </Button>
      </PageHeader>

      <ListSearch
        value={search}
        onChange={setSearch}
        label="Rechercher un utilisateur"
        placeholder="Rechercher par nom ou email"
      />

      <ListSummary
        total={state.kind === "ready" ? state.result.total : state.kind === "loading" ? null : undefined}
        noun={{ one: "utilisateur", many: "utilisateurs" }}
      />

      <div className={LIST_SURFACE}>
        <Table className={noRows ? undefined : LIST_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead className={NAME_CELL}>Nom</TableHead>
              <TableHead className={EMAIL_CELL}>Email</TableHead>
              <TableHead className={ROLE_CELL}>Rôle</TableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <TableHead className={`text-right ${ACTIONS_CELL}`}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.kind === "loading" &&
              Array.from({ length: 4 }, (_, index) => (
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
                    <Users />
                  </IconDisc>
                  <p className="text-sm text-muted-foreground">
                    {query ? "Aucun utilisateur ne correspond à cette recherche." : "Aucun utilisateur"}
                  </p>
                </TableCell>
              </TableRow>
            )}

            {state.kind === "ready" &&
              state.result.data.map((user) => (
                <TableRow key={user.id} className={user.isActive ? undefined : "text-muted-foreground"}>
                  <TableCell className={`font-medium ${NAME_CELL}`}>
                    <div className="flex">
                      <span className="md:hidden">
                        <BidiText>{user.name}</BidiText>
                      </span>
                      <BidiText truncate className="hidden md:block">
                        {user.name}
                      </BidiText>
                      {user.id === currentUser.id && (
                        <span className="ml-2 shrink-0 text-xs leading-5 font-normal text-muted-foreground">(vous)</span>
                      )}
                    </div>
                    <p className="text-xs font-normal text-muted-foreground md:truncate xl:hidden" title={user.email}>
                      {user.email}
                    </p>
                    <p className="text-xs font-normal text-muted-foreground md:hidden">
                      {ROLE_LABELS[user.role]}
                      {!user.isActive && " · désactivé"}
                    </p>
                  </TableCell>
                  <TableCell className={EMAIL_CELL}>
                    <BidiText truncate>{user.email}</BidiText>
                  </TableCell>
                  <TableCell className={ROLE_CELL}>
                    <Badge variant={user.role === "ADMIN" ? "default" : "outline"}>
                      {ROLE_LABELS[user.role]}
                    </Badge>
                  </TableCell>
                  <TableCell className={STATUS_CELL}>
                    <Badge variant={user.isActive ? "success" : "secondary"}>
                      {user.isActive ? "Actif" : "Désactivé"}
                    </Badge>
                  </TableCell>
                  <TableCell className={ACTIONS_CELL}>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => openEdit(user)}
                        aria-label={`Modifier ${user.name}`}
                        title="Modifier"
                      >
                        <Pencil aria-hidden="true" />
                      </Button>
                      {user.id !== currentUser.id && (
                        <ToggleActiveButton user={user} onDone={reload} />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      {state.kind === "ready" && (
        <ListPagination page={page} pageSize={PAGE_SIZE} total={state.result.total} onPage={setPage} />
      )}

      <UserFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        user={editing}
        currentUserId={currentUser.id}
        onSaved={reload}
      />
    </div>
  );
}
