"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, FileSearch, Pencil, RefreshCw, SearchX } from "lucide-react";
import { toast } from "sonner";
import { BidiText, CaseName, FileName, isolate } from "@/components/bidi-text";
import { DeleteDocumentButton } from "@/components/documents/delete-document-button";
import { DocumentAnalysisCard } from "@/components/documents/document-analysis-card";
import { DocumentEditDialog } from "@/components/documents/document-edit-dialog";
import { DocumentStatusBadge } from "@/components/documents/document-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatFileSize } from "@/lib/format";
import { DOCUMENT_CATEGORY_LABELS } from "@/lib/labels";
import type { DocumentView } from "@/lib/types";

const POLL_INTERVAL_MS = 3_000;
/** 60 × 3 s = 3 minutes of visible polling. */
const POLL_MAX_TRIES = 60;

type DetailState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; document: DocumentView };

/**
 * /documents/[id]: the file (open, download), its case and client, category and tags, the
 * extracted text, and the "Analyse IA" card (polled while the analysis is pending).
 */
export function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  // Polling gave up after POLL_MAX_TRIES; "Actualiser" restarts it (pollKey).
  const [stalled, setStalled] = useState(false);
  const [pollKey, setPollKey] = useState(0);

  const analysing =
    state.kind === "ready" &&
    (state.document.processingStatus === "UPLOADED" || state.document.processingStatus === "PROCESSING");
  // After the analysis, a few seconds more before the search and the assistant can find it.
  const indexing =
    state.kind === "ready" && !analysing && state.document.textLength > 0 && state.document.searchIndex === null;
  const pending = analysing || indexing;

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<DocumentView>(`/documents/${id}`, { signal: controller.signal })
      .then((document) => setState({ kind: "ready", document }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // 404 = doesn't exist or its case isn't assigned to this user; 400 = malformed id.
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

  /**
   * While the AI analysis is waiting or running, reload the document every 3 s, quietly (no
   * loading state; an error keeps what is shown). Paused while the tab is hidden; gives up after
   * ~3 minutes of visible polling ("Actualiser" starts again). Stops once the analysis is over and the text is indexed.
   */
  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;

    async function poll() {
      if (cancelled) return;
      if (window.document.hidden) {
        timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
        return;
      }
      if (tries >= POLL_MAX_TRIES) {
        setStalled(true);
        return;
      }
      tries += 1;
      controller = new AbortController();
      try {
        const updated = await api<DocumentView>(`/documents/${id}`, { signal: controller.signal });
        if (!cancelled) setState({ kind: "ready", document: updated });
      } catch (error) {
        // Deleted meanwhile, or its case unassigned: same page as a missing document.
        if (!cancelled && error instanceof ApiError && error.status === 404) {
          setState({ kind: "not-found" });
          return;
        }
        // Anything else (network, server waking up): keep the last data and try again.
      }
      if (!cancelled) timer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    }

    // After "Actualiser", check at once; otherwise wait one interval.
    timer = setTimeout(() => void poll(), pollKey > 0 ? 0 : POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [pending, id, pollKey]);

  /**
   * The file is private: ask the backend for a link valid 5 minutes. To open it, the tab is
   * opened right away, during the click, so the browser doesn't block it as a pop-up.
   */
  async function openFile(download: boolean) {
    const tab = download ? null : window.open("", "_blank");
    if (tab) tab.opener = null;
    setOpening(true);
    try {
      const { url } = await api<{ url: string }>(`/documents/${id}/file?download=${download}`);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (error) {
      tab?.close();
      toast.error(error instanceof ApiError ? error.message : "Impossible d'ouvrir le fichier.");
    } finally {
      setOpening(false);
    }
  }

  const backLink = (
    <Link
      href="/documents"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Documents
    </Link>
  );

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        {backLink}
        <Skeleton className="h-8 w-80" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-56 lg:col-span-2" />
          <Skeleton className="h-56" />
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
          <h1 className="font-medium">{notFound ? "Document introuvable" : state.message}</h1>
          {notFound ? (
            <p className="text-sm text-muted-foreground">
              Ce document n&apos;existe pas, a été supprimé, ou son dossier ne vous est pas assigné.
            </p>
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

  const { document } = state;
  const archived = document.case?.status === "ARCHIVED";
  const info: { label: string; value: React.ReactNode }[] = [
    {
      label: "Dossier",
      value: document.case ? (
        <Link href={`/dossiers/${document.case.id}`} className="hover:underline">
          <CaseName kase={document.case} />
        </Link>
      ) : null,
    },
    {
      label: "Client",
      value: document.client ? (
        <Link href={`/clients/${document.client.id}`} className="hover:underline">
          <BidiText>{document.client.displayName}</BidiText>
        </Link>
      ) : null,
    },
    { label: "Fichier", value: `${document.fileType} · ${formatFileSize(document.size)}` },
    {
      label: "Ajouté",
      value: `le ${formatDateTime(document.createdAt)}${document.uploadedBy ? ` par ${isolate(document.uploadedBy.name)}` : ""}`,
    },
    {
      label: "Catégorie",
      value: document.category ? DOCUMENT_CATEGORY_LABELS[document.category] : null,
    },
    {
      label: "Tags",
      value:
        document.tags.length > 0 ? (
          <span className="flex flex-wrap gap-1">
            {document.tags.map((tag) => (
              <Badge key={tag} variant="secondary">
                <BidiText>{tag}</BidiText>
              </Badge>
            ))}
          </span>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-semibold wrap-anywhere">
            <BidiText>{document.title}</BidiText>
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <DocumentStatusBadge status={document.processingStatus} />
            <FileName name={document.originalName} className="text-muted-foreground" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {document.fileType === "PDF" && (
            <Button variant="outline" onClick={() => void openFile(false)} disabled={opening}>
              <ExternalLink data-icon="inline-start" aria-hidden="true" />
              Ouvrir
            </Button>
          )}
          <Button variant="outline" onClick={() => void openFile(true)} disabled={opening}>
            <Download data-icon="inline-start" aria-hidden="true" />
            Télécharger
          </Button>
          {document.permissions.edit && !archived && (
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Modifier
            </Button>
          )}
          {document.permissions.delete && !archived && (
            <DeleteDocumentButton document={document} onDeleted={() => router.push("/documents")} />
          )}
        </div>
      </div>

      {archived && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          Le dossier de ce document est archivé : le document est en lecture seule.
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
                    <dd className="text-sm break-words">
                      {item.value ?? <span className="text-muted-foreground">—</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Texte extrait</CardTitle>
            </CardHeader>
            <CardContent>
              {document.textLength === 0 ? (
                <p className="text-sm text-muted-foreground">Aucun texte n&apos;a pu être lu dans ce fichier.</p>
              ) : (
                <details>
                  <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">
                    Afficher le début du texte ({document.textLength.toLocaleString("fr-FR")} caractères)
                  </summary>
                  <p className="mt-3 max-h-96 overflow-y-auto text-sm whitespace-pre-line" dir="auto">
                    {document.textPreview}
                    {document.textLength > document.textPreview.length && " …"}
                  </p>
                </details>
              )}
              {document.textLength > 0 && (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FileSearch className="size-3.5 shrink-0" aria-hidden="true" />
                  {document.searchIndex
                    ? `Indexé pour la recherche · ${document.searchIndex.chunkCount} passage${document.searchIndex.chunkCount > 1 ? "s" : ""}${document.searchIndex.truncated ? " (début du texte seulement : document très long)" : ""}`
                    : analysing
                      ? "Pas encore indexé pour la recherche (après l'analyse IA)"
                      : stalled
                        ? "Pas encore indexé : la recherche et l'assistant ne trouvent pas encore ce document"
                        : "Indexation en cours : la recherche et l'assistant trouveront ce document dans quelques secondes"}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <DocumentAnalysisCard
          document={document}
          archived={archived}
          stalled={stalled && analysing}
          onRefresh={() => {
            setStalled(false);
            setPollKey((key) => key + 1);
          }}
          onUpdated={(updated) => setState({ kind: "ready", document: updated })}
        />
      </div>

      {document.permissions.edit && (
        <DocumentEditDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          document={document}
          onSaved={(saved) => setState({ kind: "ready", document: saved })}
        />
      )}
    </div>
  );
}
