"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { ArrowLeft, Pencil, RefreshCw, SearchX, Sparkles } from "lucide-react";
import { ArchiveCaseButton } from "@/components/cases/archive-case-button";
import { CaseDeadlines } from "@/components/cases/case-deadlines";
import { CaseEvents } from "@/components/cases/case-events";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { CaseRecommendations } from "@/components/cases/case-recommendations";
import { CaseStatusBadge } from "@/components/cases/case-status-badge";
import { CaseStatusSelect } from "@/components/cases/case-status-select";
import { useCaseRecommendations } from "@/components/cases/use-case-recommendations";
import { DocumentsView } from "@/components/documents/documents-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, ApiError } from "@/lib/api";
import { deadlineState, formatDate } from "@/lib/format";
import { CASE_TYPE_LABELS } from "@/lib/labels";
import type { Assignee, Case } from "@/lib/types";

const TABS = ["overview", "documents", "deadlines", "events", "analysis"];

type DetailState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | { kind: "ready"; kase: Case };

/**
 * /dossiers/[id]: tabs "Aperçu" (details, team), "Documents", "Échéances", "Agenda" (hearings,
 * meetings, reminders) and "Analyse IA" (suggestions); edit, status and archive for those allowed.
 */
export function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  // The open tab is in the URL (?tab=), so other pages can link to it and a reload keeps it.
  const wantedTab = useSearchParams().get("tab");
  const tab = wantedTab && TABS.includes(wantedTab) ? wantedTab : "overview";
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  const [retryKey, setRetryKey] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  const recommendations = useCaseRecommendations(id);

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

  // On a phone the open tab can be outside the visible part of the bar (a link with ?tab=analysis).
  useEffect(() => {
    const list = tabsRef.current;
    const active = list?.querySelector<HTMLElement>("[data-state=active]");
    if (!list || !active) return;
    list.scrollLeft += active.getBoundingClientRect().left - list.getBoundingClientRect().left - 48;
  }, [tab, caseId]);

  const backLink = (
    <Link
      href="/dossiers"
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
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
          <p className="font-medium">{notFound ? "Dossier introuvable" : state.message}</p>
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
  const onChanged = (updated: Case) => setState({ kind: "ready", kase: updated });
  const overdue = kase.deadlines.filter((deadline) => deadlineState(deadline) === "overdue").length;
  const info: { label: string; value?: string; dir?: "auto" }[] = [
    { label: "Type", value: CASE_TYPE_LABELS[kase.type] },
    { label: "Juridiction", value: kase.court, dir: "auto" },
    { label: "Partie adverse", value: kase.opposingParty, dir: "auto" },
    {
      label: "Ouvert",
      value: `le ${formatDate(kase.createdAt)}${kase.createdBy ? ` par ${kase.createdBy.name}` : ""}`,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {backLink}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">{kase.reference}</p>
          <h2 className="text-2xl font-semibold" dir="auto">
            {kase.title}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <CaseStatusBadge status={kase.status} />
            <Badge variant="outline">{CASE_TYPE_LABELS[kase.type]}</Badge>
            {kase.client && (
              <span className="text-muted-foreground">
                Client :{" "}
                <Link
                  href={`/clients/${kase.client.id}`}
                  className="text-foreground hover:underline"
                  dir="auto"
                >
                  {kase.client.displayName}
                </Link>
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {kase.permissions.changeStatus && !archived && (
            <CaseStatusSelect kase={kase} onDone={onChanged} />
          )}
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

      <Tabs value={tab} onValueChange={(value) => window.history.replaceState(null, "", `?tab=${value}`)}>
        {/* Scrolls sideways on a phone, without a scrollbar. */}
        <TabsList ref={tabsRef} className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
          <TabsTrigger value="overview">Aperçu</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="deadlines">
            Échéances
            {overdue > 0 && (
              <span
                className="ml-1 rounded-full bg-destructive px-1.5 text-xs font-medium text-white"
                aria-label={`${overdue} en retard`}
              >
                {overdue}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="events">Agenda</TabsTrigger>
          <TabsTrigger value="analysis">
            <Sparkles className="text-primary" aria-hidden="true" />
            Analyse IA
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Aperçu</CardTitle>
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
                {kase.description && (
                  <div className="mt-4 border-t pt-4">
                    <p className="text-xs text-muted-foreground">Description</p>
                    <p className="text-sm whitespace-pre-line" dir="auto">
                      {kase.description}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Équipe</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <TeamList title="Avocats" people={kase.assignedLawyers} />
                <TeamList title="Assistants" people={kase.assignedAssistants} />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <DocumentsView
            fixedCase={documentsCase}
            canUpload={kase.permissions.manageDocuments && !archived}
          />
        </TabsContent>

        <TabsContent value="deadlines" className="mt-4">
          <CaseDeadlines kase={kase} onChanged={onChanged} />
        </TabsContent>

        <TabsContent value="events" className="mt-4">
          <CaseEvents kase={kase} />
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

function TeamList({ title, people }: { title: string; people: Assignee[] }) {
  return (
    <div>
      <p className="mb-1.5 text-xs text-muted-foreground">{title}</p>
      {people.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun</p>
      ) : (
        <ul className="flex flex-col gap-1 text-sm">
          {people.map((person) => (
            <li key={person.id} dir="auto">
              {person.name}
              {!person.isActive && <span className="text-muted-foreground"> (inactif)</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
