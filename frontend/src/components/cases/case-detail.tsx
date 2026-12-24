"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Pencil, RefreshCw, SearchX, Sparkles } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { ArchiveCaseButton } from "@/components/cases/archive-case-button";
import { CaseDeadlines } from "@/components/cases/case-deadlines";
import { CaseEvents } from "@/components/cases/case-events";
import { CaseFacts } from "@/components/cases/case-facts";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { CaseOverviewTab } from "@/components/cases/case-overview-tab";
import { CaseQuickActions } from "@/components/cases/case-quick-actions";
import { CaseRecommendations } from "@/components/cases/case-recommendations";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { CaseStatusSelect } from "@/components/cases/case-status-select";
import { useCaseOverview } from "@/components/cases/use-case-overview";
import { useCaseRecommendations } from "@/components/cases/use-case-recommendations";
import { DocumentsView } from "@/components/documents/documents-view";
import { useQuickCreate } from "@/components/layout/quick-create";
import { ScrollTabsList, TabCount } from "@/components/scroll-tabs-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { api, ApiError } from "@/lib/api";
import { deadlineState } from "@/lib/format";
import { CASE_TYPE_LABELS } from "@/lib/labels";
import type { Case } from "@/lib/types";

const TABS = ["overview", "documents", "deadlines", "events", "analysis"] as const;
type Tab = (typeof TABS)[number];

type DetailState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; kase: Case };

/**
 * /dossiers/[id]. On every tab: client, status, next hearing and deadline, team, last activity, and
 * what can be added. Tabs "Aperçu" (dates to come, latest documents and activity, details),
 * "Documents", "Échéances", "Agenda" (hearings, meetings, reminders) and "Analyse IA" (suggestions).
 */
export function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  // The open tab is in the URL (?tab=), so other pages can link to it and a reload keeps it.
  const wantedTab = useSearchParams().get("tab");
  const tab = TABS.find((value) => value === wantedTab) ?? "overview";
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const recommendations = useCaseRecommendations(id);
  // Goes up when something was added to the case or changed; with the events added from the top bar.
  const [changes, setChanges] = useState(0);
  const { eventsVersion } = useQuickCreate();
  const version = `${changes}-${eventsVersion}`;
  const overview = useCaseOverview(id, version);

  // Stable while the case's reference and title don't change (the upload dialog resets on a new object).
  const readyCase = state.kind === "ready" ? state.kase : null;
  const caseId = readyCase?.id;
  const caseReference = readyCase?.reference;
  const caseTitle = readyCase?.title;
  const documentsCase = useMemo(
    () =>
      caseId && caseReference && caseTitle !== undefined
        ? { id: caseId, reference: caseReference, title: caseTitle }
        : undefined,
    [caseId, caseReference, caseTitle],
  );

  useEffect(() => {
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ kind: "loading" });
    api<Case>(`/cases/${id}`, { signal: controller.signal })
      .then((kase) => setState({ kind: "ready", kase }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // 404 = doesn't exist or not assigned to this user; 400 = malformed id in the URL.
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

  const backLink = (
    <Link
      href="/dossiers"
      className="touch-link inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Dossiers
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
          <h1 className="font-medium">{notFound ? "Dossier introuvable" : state.message}</h1>
          {notFound ? (
            <p className="text-sm text-muted-foreground">
              Ce dossier n&apos;existe pas ou ne vous est pas assigné.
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

  const { kase } = state;
  const archived = kase.status === "ARCHIVED";
  const refresh = () => setChanges((count) => count + 1);
  const onChanged = (updated: Case) => {
    setState({ kind: "ready", kase: updated });
    refresh();
  };
  const openTab = (next: Tab) => {
    window.history.replaceState(null, "", `?tab=${next}`);
    // A document read by the AI meanwhile, a colleague's change.
    if (next === "overview") refresh();
  };
  const todo = kase.deadlines.filter((deadline) => !deadline.done);
  const overdue = todo.filter((deadline) => deadlineState(deadline) === "overdue").length;
  const counts = overview.kind === "ready" ? overview.overview.counts : null;
  const canChangeStatus = kase.permissions.changeStatus && !archived;

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">{kase.reference}</p>
          <h1 className="text-2xl font-semibold wrap-anywhere">
            <BidiText>{kase.title}</BidiText>
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {/* The menu on the right already shows it to those who can change it. */}
            {!canChangeStatus && <CaseStatusBadge status={kase.status} />}
            <Badge variant="outline">{CASE_TYPE_LABELS[kase.type]}</Badge>
            {kase.client && (
              <span className="text-muted-foreground">
                Client :{" "}
                <Link href={`/clients/${kase.client.id}`} className="touch-link text-foreground hover:underline">
                  <BidiText>{kase.client.displayName}</BidiText>
                </Link>
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canChangeStatus && <CaseStatusSelect kase={kase} onDone={onChanged} />}
          {kase.permissions.edit && !archived && (
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil data-icon="inline-start" aria-hidden="true" />
              Modifier
            </Button>
          )}
          {kase.permissions.changeStatus && <ArchiveCaseButton kase={kase} onDone={onChanged} />}
        </div>
      </div>

      {archived && (
        <p className="rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          Ce dossier est archivé : il est en lecture seule.
          {kase.permissions.changeStatus && " Restaurez-le pour le modifier."}
        </p>
      )}

      <CaseFacts kase={kase} overview={overview} onOpenTab={openTab} />

      <Tabs value={tab} onValueChange={(value) => openTab(value as Tab)}>
        {/* One line when it fits; otherwise the actions go above the tabs. */}
        <div className="flex flex-wrap-reverse items-center justify-between gap-3">
          <ScrollTabsList active={tab}>
            <TabsTrigger value="overview">Aperçu</TabsTrigger>
            <TabsTrigger value="documents">
              Documents
              {counts && <TabCount count={counts.documents} />}
            </TabsTrigger>
            <TabsTrigger value="deadlines">
              Échéances
              <TabCount
                count={todo.length}
                label={overdue > 0 ? `${todo.length} à faire, dont ${overdue} en retard` : `${todo.length} à faire`}
                urgent={overdue > 0}
              />
            </TabsTrigger>
            <TabsTrigger value="events">
              Agenda
              {counts && <TabCount count={counts.upcomingEvents} label={`${counts.upcomingEvents} à venir`} />}
            </TabsTrigger>
            <TabsTrigger value="analysis">
              <Sparkles className="text-primary" aria-hidden="true" />
              Analyse IA
            </TabsTrigger>
          </ScrollTabsList>
          {documentsCase && (
            <CaseQuickActions
              kase={kase}
              picked={documentsCase}
              onCase={onChanged}
              // Shown in the list, where its status follows the analysis.
              onDocument={() => {
                refresh();
                openTab("documents");
              }}
              onHearing={refresh}
            />
          )}
        </div>

        <TabsContent value="overview" className="mt-4">
          <CaseOverviewTab kase={kase} overview={overview} onOpenTab={openTab} onRetry={refresh} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <DocumentsView
            fixedCase={documentsCase}
            canUpload={kase.permissions.manageDocuments && !archived}
            version={version}
            onUploaded={refresh}
          />
        </TabsContent>

        <TabsContent value="deadlines" className="mt-4">
          <CaseDeadlines kase={kase} onChanged={onChanged} />
        </TabsContent>

        <TabsContent value="events" className="mt-4">
          <CaseEvents kase={kase} version={version} onChanged={refresh} />
        </TabsContent>

        <TabsContent value="analysis" className="mt-4">
          <CaseRecommendations state={recommendations.state} archived={archived} onRun={recommendations.run} />
        </TabsContent>
      </Tabs>

      {kase.permissions.edit && (
        <CaseFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          kase={kase}
          onSaved={onChanged}
        />
      )}
    </div>
  );
}
