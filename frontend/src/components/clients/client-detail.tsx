"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, FolderOpen, Pencil, RefreshCw, SearchX } from "lucide-react";
import { ArchiveClientButton } from "@/components/clients/archive-client-button";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { ClientHistory } from "@/components/clients/client-history";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { CLIENT_STATUS_LABELS, CLIENT_TYPE_LABELS } from "@/lib/labels";
import type { Client } from "@/lib/types";

type DetailState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; client: Client };

/** /clients/[id]: client info, cases (Day 4) and the activity timeline. */
export function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [historyKey, setHistoryKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Client>(`/clients/${id}`, { signal: controller.signal })
      .then((client) => setState({ kind: "ready", client }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // 400 = malformed id in the URL: same as "doesn't exist" for the user.
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          setState({ kind: "not-found" });
        } else {
          setState({
            kind: "error",
            message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
          });
        }
      });
    return () => controller.abort();
  }, [id, retryKey]);

  /** After an edit, archive or restore: show the new data and refresh the timeline. */
  function onChanged(client: Client) {
    setState({ kind: "ready", client });
    setHistoryKey((key) => key + 1);
  }

  const backLink = (
    <Link
      href="/clients"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Clients
    </Link>
  );

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {backLink}
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (state.kind === "not-found" || state.kind === "error") {
    const notFound = state.kind === "not-found";
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        <div className="flex flex-col items-center gap-2 rounded-lg border bg-card py-16 text-center">
          <SearchX className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">{notFound ? "Client introuvable" : state.message}</p>
          {notFound ? (
            <p className="text-sm text-muted-foreground">Ce client n&apos;existe pas ou plus.</p>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setRetryKey((key) => key + 1)}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Réessayer
            </Button>
          )}
        </div>
      </div>
    );
  }

  const { client } = state;
  const archived = client.status === "ARCHIVED";
  const isCompany = client.type === "COMPANY";
  const representative = [client.firstName, client.lastName].filter(Boolean).join(" ");

  const info: { label: string; value?: string; dir?: "auto" }[] = [
    ...(isCompany
      ? [
          { label: "Raison sociale", value: client.companyName, dir: "auto" as const },
          { label: "ICE", value: client.ice },
          { label: "Représentant légal", value: representative || undefined, dir: "auto" as const },
        ]
      : [
          { label: "Prénom", value: client.firstName, dir: "auto" as const },
          { label: "Nom", value: client.lastName, dir: "auto" as const },
          { label: "CIN", value: client.cin },
        ]),
    { label: "Email", value: client.email },
    { label: "Téléphone", value: client.phone },
    { label: "Adresse", value: client.address, dir: "auto" },
    { label: "Ville", value: client.city, dir: "auto" },
    {
      label: "Créé",
      value: `le ${formatDate(client.createdAt)}${client.createdBy ? ` par ${client.createdBy.name}` : ""}`,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl font-semibold" dir="auto">
            {client.displayName}
          </h2>
          <div className="flex gap-2">
            <Badge variant="outline">{CLIENT_TYPE_LABELS[client.type]}</Badge>
            <Badge variant={archived ? "secondary" : "success"}>{CLIENT_STATUS_LABELS[client.status]}</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          {!archived && (
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Modifier
            </Button>
          )}
          <ArchiveClientButton client={client} onDone={onChanged} />
        </div>
      </div>

      {archived && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          Ce client est archivé : ses informations sont en lecture seule. Restaurez-le pour le modifier.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Informations</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
                {info.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{item.label}</dt>
                    <dd className="text-sm break-words" dir={item.value ? item.dir : undefined}>
                      {item.value ?? <span className="text-muted-foreground">—</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              {client.notes && (
                <div className="mt-4 border-t pt-4">
                  <p className="text-xs text-muted-foreground">Notes</p>
                  <p className="text-sm whitespace-pre-line" dir="auto">
                    {client.notes}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Dossiers</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="py-6 text-center">
                <FolderOpen className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Aucun dossier pour ce client.</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Historique</CardTitle>
          </CardHeader>
          <CardContent>
            <ClientHistory clientId={client.id} reloadKey={historyKey} />
          </CardContent>
        </Card>
      </div>

      <ClientFormDialog open={editOpen} onOpenChange={setEditOpen} client={client} onSaved={onChanged} />
    </div>
  );
}
