"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  FileText,
  FolderPlus,
  History,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatRelative } from "@/lib/format";
import {
  ACTIVITY_ACTION_LABELS,
  CASE_ACTIVITY_LABELS,
  CASE_FIELD_LABELS,
  CASE_STATUS_LABELS,
  CLIENT_FIELD_LABELS,
  DOCUMENT_ACTIVITY_LABELS,
  EVENT_ACTIVITY_LABELS,
  EVENT_FIELD_LABELS,
} from "@/lib/labels";
import type { ActivityAction, ActivityEntry, CaseStatus, Paginated } from "@/lib/types";

const PAGE_SIZE = 20;

const ACTION_ICONS: Record<ActivityAction, LucideIcon> = {
  CREATED: Plus,
  UPDATED: Pencil,
  ARCHIVED: Archive,
  UNARCHIVED: ArchiveRestore,
  STATUS_CHANGED: RefreshCw,
  CASE_OPENED: FolderPlus,
  DOCUMENT_ADDED: FileText,
  DELETED: Trash2,
};

const statusLabel = (status: string) => CASE_STATUS_LABELS[status as CaseStatus] ?? status;

/** Where the entry's label links: the document (if it still may exist), else its case. */
function labelHref(entry: ActivityEntry): string | undefined {
  if (entry.entityType === "DOCUMENT") {
    return entry.action === "DELETED" ? undefined : `/documents/${entry.entityId}`;
  }
  return entry.caseId ? `/dossiers/${entry.caseId}` : undefined;
}

/** Title, changed fields and status change of an entry, in French, by what it is about. */
function describe(entry: ActivityEntry): { title: string; fields: string[]; change?: string } {
  const isCase = entry.entityType === "CASE";
  const isEvent = entry.entityType === "EVENT";
  const title =
    (isCase && CASE_ACTIVITY_LABELS[entry.action]) ||
    (entry.entityType === "DOCUMENT" && DOCUMENT_ACTIVITY_LABELS[entry.action]) ||
    (isEvent && EVENT_ACTIVITY_LABELS[entry.action]) ||
    ACTIVITY_ACTION_LABELS[entry.action];
  const fieldLabels = isCase ? CASE_FIELD_LABELS : isEvent ? EVENT_FIELD_LABELS : CLIENT_FIELD_LABELS;
  const fields = entry.details?.fields?.map((field) => fieldLabels[field] ?? field) ?? [];
  const { from, to } = entry.details ?? {};
  let change: string | undefined;
  if (entry.action === "STATUS_CHANGED" && from && to) change = `${statusLabel(from)} → ${statusLabel(to)}`;
  else if (entry.action === "UNARCHIVED" && isCase && to) change = `Statut rétabli : ${statusLabel(to)}`;
  return { title, fields, change };
}

type HistoryState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; entries: ActivityEntry[]; total: number; page: number };

/**
 * The client's automatic activity timeline, newest first: the client's own changes and those
 * of its cases (the API leaves out cases the reader can't access). Reloads when reloadKey changes.
 */
export function ClientHistory({ clientId, reloadKey }: { clientId: string; reloadKey: number }) {
  const [state, setState] = useState<HistoryState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<ActivityEntry>>(`/clients/${clientId}/history?page=1&limit=${PAGE_SIZE}`, {
      signal: controller.signal,
    })
      .then((result) => setState({ kind: "ready", entries: result.data, total: result.total, page: 1 }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [clientId, reloadKey, retryKey]);

  const loadMore = useCallback(async () => {
    if (state.kind !== "ready") return;
    setLoadingMore(true);
    try {
      const next = state.page + 1;
      const result = await api<Paginated<ActivityEntry>>(
        `/clients/${clientId}/history?page=${next}&limit=${PAGE_SIZE}`,
      );
      setState({
        kind: "ready",
        entries: [...state.entries, ...result.data],
        total: result.total,
        page: next,
      });
    } catch {
      // Keep what is shown; the button stays available to try again.
    } finally {
      setLoadingMore(false);
    }
  }, [clientId, state]);

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="flex gap-3">
            <Skeleton className="size-7 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="py-6 text-center">
        <p className="mb-3 text-sm text-muted-foreground">{state.message}</p>
        <Button variant="outline" size="sm" onClick={() => setRetryKey((key) => key + 1)}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  if (state.entries.length === 0) {
    return (
      <div className="py-6 text-center">
        <History className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Aucune activité pour le moment.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ol className="relative flex flex-col gap-5 before:absolute before:top-2 before:bottom-2 before:left-3.5 before:w-px before:bg-border">
        {state.entries.map((entry) => {
          const Icon = ACTION_ICONS[entry.action];
          const { title, fields, change } = describe(entry);
          const label = entry.details?.label;
          const href = labelHref(entry);
          return (
            <li key={entry.id} className="relative flex gap-3">
              <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground">
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 pt-0.5">
                <p className="text-sm font-medium">
                  {title}
                  {label && (
                    <span className="font-normal">
                      {" · "}
                      {href ? (
                        <Link href={href} className="hover:underline" dir="auto">
                          {label}
                        </Link>
                      ) : (
                        <span dir="auto">{label}</span>
                      )}
                    </span>
                  )}
                </p>
                {change && <p className="text-sm text-muted-foreground">{change}</p>}
                {fields.length > 0 && (
                  <p className="text-sm text-muted-foreground">Champs modifiés : {fields.join(", ")}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  par {entry.user?.name ?? "un utilisateur inconnu"} ·{" "}
                  <time dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>
                    {formatRelative(entry.createdAt)}
                  </time>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {state.entries.length < state.total && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => void loadMore()} disabled={loadingMore}>
          {loadingMore && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />}
          Voir plus
        </Button>
      )}
    </div>
  );
}
