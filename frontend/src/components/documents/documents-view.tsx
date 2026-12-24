"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, FileType2, RefreshCw, Search, Upload } from "lucide-react";
import { BidiText, FileName } from "@/components/bidi-text";
import type { PickedCase } from "@/components/documents/case-picker";
import { DocumentStatusBadge } from "@/components/documents/document-status-badge";
import { UploadDocumentDialog } from "@/components/documents/upload-document-dialog";
import { FilterChip } from "@/components/filter-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { LIST_TABLE, MAIN_CELL, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { formatDate, formatDay } from "@/lib/format";
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABELS,
  PROCESSING_STATUS_LABELS,
  PROCESSING_STATUSES,
} from "@/lib/labels";
import type { DocumentListItem, Paginated } from "@/lib/types";
import { dayParam, oneOf, useFilterParams } from "@/lib/use-filter-params";

const PAGE_SIZE = 20;
const ALL = "ALL";
// Under 1280 px the category and the date are written under the title, and on a phone the case too.
// The tags come last (1400 px).
const TITLE_CELL = `pl-4 ${MAIN_CELL}`;
const CASE_CELL = "hidden md:table-cell md:w-44";
const CATEGORY_CELL = "hidden xl:table-cell xl:w-43";
const TAGS_CELL = "hidden min-[87.5rem]:table-cell min-[87.5rem]:w-40";
const STATUS_CELL = "pr-4 md:w-40 xl:pr-2";
const DATE_CELL = "hidden pr-4 xl:table-cell xl:w-30";
const LIST_POLL_INTERVAL_MS = 5_000;
/** 36 × 5 s = 3 minutes of visible polling. */
const LIST_POLL_MAX_TRIES = 36;

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; result: Paginated<DocumentListItem> };

type DocumentsViewProps = {
  /** On a case page: only that case's documents, uploads go to it, no "Dossier" column. */
  fixedCase?: PickedCase;
  /** Show the upload button (on a case: `permissions.manageDocuments` and not archived). */
  canUpload: boolean;
};

/**
 * Documents the user can see (those of their cases; all for an admin): keyword search in the
 * title, tags and text, category / status / tag filters, upload. Used by /documents (filters in the
 * URL) and the "Documents" tab of a case (filters in memory: the URL is the case's).
 */
export function DocumentsView({ fixedCase, canUpload }: DocumentsViewProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useFilterParams(!fixedCase);
  const category = oneOf(filters.get("category"), DOCUMENT_CATEGORIES);
  const status = oneOf(filters.get("status"), PROCESSING_STATUSES);
  const tag = filters.get("tag");
  const analyzedFrom = dayParam(filters.get("analyzedFrom"));
  // The page belongs to these filters: other ones, from a menu or a link, start again at page 1.
  const filterKey = [query, category, status, tag, analyzedFrom].join("\n");
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const setPage = (next: number) => setPageState({ filterKey, page: next });
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const [uploadOpen, setUploadOpen] = useState(false);

  // Search 300 ms after the last keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // One string for the request: the same filters and page for the first load and the refreshes.
  // (The case id only, so a new `fixedCase` object with the same case doesn't refetch.)
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (fixedCase?.id) params.set("case", fixedCase.id);
  if (query) params.set("q", query);
  if (category) params.set("category", category);
  if (status) params.set("status", status);
  if (tag) params.set("tag", tag);
  if (analyzedFrom) params.set("analyzedFrom", analyzedFrom);
  const listQuery = params.toString();

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Paginated<DocumentListItem>>(`/documents?${listQuery}`, { signal: controller.signal })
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

  // A document on screen is still waiting for, or going through, its AI analysis.
  const analysing =
    state.kind === "ready" &&
    state.result.data.some(
      (document) => document.processingStatus === "UPLOADED" || document.processingStatus === "PROCESSING",
    );

  /**
   * While `analysing`, reload the same page every 5 s, quietly (no loading state, an error keeps
   * the rows), so the status badges change by themselves. Paused while the tab is hidden; stops
   * after ~3 minutes of visible polling. A new search, filter or page cancels it (the main load
   * starts over, and polling resumes from its result).
   */
  useEffect(() => {
    if (!analysing) return;
    let cancelled = false;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;

    async function poll() {
      if (cancelled) return;
      if (window.document.hidden) {
        timer = setTimeout(() => void poll(), LIST_POLL_INTERVAL_MS);
        return;
      }
      if (tries >= LIST_POLL_MAX_TRIES) return;
      tries += 1;
      controller = new AbortController();
      try {
        const result = await api<Paginated<DocumentListItem>>(`/documents?${listQuery}`, {
          signal: controller.signal,
        });
        if (!cancelled) setState({ kind: "ready", result });
      } catch {
        // Keep the rows on screen; try again at the next interval.
      }
      if (!cancelled) timer = setTimeout(() => void poll(), LIST_POLL_INTERVAL_MS);
    }

    timer = setTimeout(() => void poll(), LIST_POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [analysing, listQuery]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);
  // Their single cell spans the hidden columns too, which a fixed table would make room for.
  const noRows = state.kind === "error" || (state.kind === "ready" && state.result.data.length === 0);
  const filtered = query !== "" || Boolean(category || status || tag || analyzedFrom);
  const columns = fixedCase ? 5 : 6;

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
              placeholder="Mots du titre, des tags ou du texte…"
              aria-label="Rechercher dans les documents"
              className="pl-8"
            />
          </div>
          <Select
            value={category ?? ALL}
            onValueChange={(value) => setFilters({ category: value === ALL ? null : value })}
          >
            <SelectTrigger aria-label="Filtrer par catégorie" className="min-w-0 flex-1 sm:w-48 sm:flex-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Toutes catégories</SelectItem>
              {DOCUMENT_CATEGORIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {DOCUMENT_CATEGORY_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={status ?? ALL}
            onValueChange={(value) => setFilters({ status: value === ALL ? null : value })}
          >
            <SelectTrigger aria-label="Filtrer par statut" className="min-w-0 flex-1 sm:w-40 sm:flex-none">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Tous statuts</SelectItem>
              {PROCESSING_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {PROCESSING_STATUS_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {(tag || analyzedFrom) && (
            // Their own line on a phone, so they don't squeeze the menus.
            <div className="flex w-full flex-wrap gap-2 sm:contents">
              {tag && (
                <FilterChip removeLabel="Retirer le filtre par tag" onRemove={() => setFilters({ tag: null })}>
                  Tag : {tag}
                </FilterChip>
              )}
              {analyzedFrom && (
                <FilterChip removeLabel="Retirer le filtre par date d'analyse" onRemove={() => setFilters({ analyzedFrom: null })}>
                  Analysés depuis le {formatDay(analyzedFrom)}
                </FilterChip>
              )}
            </div>
          )}
        </div>
        {canUpload && (
          <Button className="w-full sm:w-auto" onClick={() => setUploadOpen(true)}>
            <Upload data-icon="inline-start" aria-hidden="true" />
            Téléverser
          </Button>
        )}
      </div>

      <div className="rounded-lg border bg-card">
        <Table className={noRows ? undefined : LIST_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead className={TITLE_CELL}>Document</TableHead>
              {!fixedCase && <TableHead className={CASE_CELL}>Dossier</TableHead>}
              <TableHead className={CATEGORY_CELL}>Catégorie</TableHead>
              <TableHead className={TAGS_CELL}>Tags</TableHead>
              <TableHead className={STATUS_CELL}>Statut</TableHead>
              <TableHead className={DATE_CELL}>Ajouté le</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {state.kind === "loading" &&
              Array.from({ length: fixedCase ? 3 : 5 }, (_, index) => (
                <TableRow key={index}>
                  {[TITLE_CELL, ...(fixedCase ? [] : [CASE_CELL]), CATEGORY_CELL, TAGS_CELL, STATUS_CELL, DATE_CELL].map((className, cell) => (
                    <TableCell key={cell} className={className}>
                      <Skeleton className="h-4 w-full max-w-32" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}

            {state.kind === "error" && (
              <TableRow>
                <TableCell colSpan={columns} className="py-12 text-center whitespace-normal">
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
                <TableCell colSpan={columns} className="py-12 text-center whitespace-normal">
                  <FileText className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden="true" />
                  <p className="text-sm text-muted-foreground">
                    {filtered
                      ? "Aucun document ne correspond à ces critères."
                      : canUpload
                        ? "Aucun document pour le moment. Ajoutez le premier avec « Téléverser »."
                        : "Aucun document pour le moment."}
                  </p>
                </TableCell>
              </TableRow>
            )}

            {state.kind === "ready" &&
              state.result.data.map((document) => (
                <TableRow
                  key={document.id}
                  className="cursor-pointer"
                  onClick={() => router.push(`/documents/${document.id}`)}
                >
                  <TableCell className={TITLE_CELL}>
                    <div className="flex items-center gap-2.5">
                      <FileType2
                        className={document.fileType === "PDF" ? "size-5 shrink-0 text-destructive/70" : "size-5 shrink-0 text-primary/70"}
                        aria-label={document.fileType}
                      />
                      <div className="min-w-0">
                        <Link
                          href={`/documents/${document.id}`}
                          className="block font-medium hover:underline"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <span className="md:hidden">
                            <BidiText>{document.title}</BidiText>
                          </span>
                          <BidiText truncate className="hidden md:block">
                            {document.title}
                          </BidiText>
                        </Link>
                        <FileName
                          truncate
                          name={document.originalName}
                          className="hidden text-xs text-muted-foreground xl:flex"
                        />
                        <p className="text-xs text-muted-foreground md:truncate xl:hidden">
                          {!fixedCase && document.case && (
                            <span className="md:hidden">{document.case.reference} · </span>
                          )}
                          {[
                            document.category && DOCUMENT_CATEGORY_LABELS[document.category],
                            formatDate(document.createdAt),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  {!fixedCase && (
                    <TableCell className={CASE_CELL}>
                      {document.case ? (
                        <>
                          <Link
                            href={`/dossiers/${document.case.id}`}
                            className="font-medium whitespace-nowrap hover:underline"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {document.case.reference}
                          </Link>
                          <BidiText truncate className="text-xs text-muted-foreground">
                            {document.client?.displayName ?? "—"}
                          </BidiText>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell className={CATEGORY_CELL}>
                    {document.category ? (
                      DOCUMENT_CATEGORY_LABELS[document.category]
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className={TAGS_CELL}>
                    <div className="flex flex-wrap gap-1">
                      {document.tags.map((value) => (
                        <button
                          key={value}
                          type="button"
                          title={`Filtrer par « ${value} »`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setFilters({ tag: value });
                          }}
                        >
                          <Badge variant="secondary" className="max-w-36 hover:bg-muted-foreground/20">
                            <BidiText truncate>{value}</BidiText>
                          </Badge>
                        </button>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className={STATUS_CELL}>
                    <DocumentStatusBadge status={document.processingStatus} />
                  </TableCell>
                  <TableCell className={`text-muted-foreground ${DATE_CELL}`}>
                    {formatDate(document.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>

      {state.kind === "ready" && state.result.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {page} sur {Math.ceil(state.result.total / PAGE_SIZE)} · {state.result.total} documents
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

      {canUpload && (
        <UploadDocumentDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          fixedCase={fixedCase}
          // From /documents: open the new document. From a case: stay and show it in the list.
          onUploaded={(document) => (fixedCase ? reload() : router.push(`/documents/${document.id}`))}
        />
      )}
    </div>
  );
}
