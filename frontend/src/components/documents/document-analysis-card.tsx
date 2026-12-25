"use client";

import { useState } from "react";
import { Clock, Languages, Loader2, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Pivot, PivotLoader } from "@/components/brand/pivot";
import { CopyButton } from "@/components/copy-button";
import { DocumentDates } from "@/components/documents/document-dates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { DOCUMENT_CATEGORY_LABELS, LANGUAGE_LABELS } from "@/lib/labels";
import type { DocumentAnalysis, DocumentView, FrenchSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  document: DocumentView;
  /** The document's case is archived: no "Relancer l'analyse", no event from a date. */
  archived: boolean;
  /** Polling gave up (the analysis takes unusually long): offer to check again. */
  stalled: boolean;
  onRefresh: () => void;
  /** The document changed: back in the queue ("Relancer l'analyse"), or its summary translated. */
  onUpdated: (document: DocumentView) => void;
};

/**
 * The "Analyse IA" card of a document: waiting, in progress, failed (with "Relancer l'analyse"),
 * or the result (category, language, summary, key points, important dates). AI text is shown
 * as plain text (React escapes it) and always with "Généré par IA, à vérifier".
 */
export function DocumentAnalysisCard({ document, archived, stalled, onRefresh, onUpdated }: Props) {
  return (
    <Card className="h-fit border-primary/20 bg-accent/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          Analyse IA
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        <AnalysisBody
          document={document}
          archived={archived}
          stalled={stalled}
          onRefresh={onRefresh}
          onUpdated={onUpdated}
        />
      </CardContent>
    </Card>
  );
}

function AnalysisBody({ document, archived, stalled, onRefresh, onUpdated }: Props) {
  const status = document.processingStatus;

  if (status === "UPLOADED" || status === "PROCESSING") {
    return (
      <div className="flex flex-col gap-3" aria-live="polite">
        {status === "PROCESSING" ? (
          <PivotLoader label="Analyse du document…" showLabel />
        ) : (
          <p className="flex items-center gap-2 font-medium">
            <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
            En attente d&apos;analyse…
          </p>
        )}
        {stalled ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-muted-foreground">L&apos;analyse prend plus de temps que prévu.</p>
            <Button variant="outline" size="sm" onClick={onRefresh}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Actualiser
            </Button>
          </div>
        ) : (
          <>
            <p className="text-muted-foreground">
              L&apos;IA lit le document pour proposer une catégorie, un résumé et les dates importantes. Cela
              peut prendre une à deux minutes.
            </p>
            <div className="flex flex-col gap-2" aria-hidden="true">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </>
        )}
      </div>
    );
  }

  if (status === "FAILED") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-destructive">{document.processingError ?? "L'analyse a échoué."}</p>
        {document.permissions.reanalyze && !archived && (
          <ReanalyzeButton documentId={document.id} onUpdated={onUpdated} />
        )}
      </div>
    );
  }

  if (!document.analysis) {
    return <p className="text-muted-foreground">Aucune analyse disponible pour ce document.</p>;
  }
  return (
    <AnalysisResult document={document} analysis={document.analysis} archived={archived} onUpdated={onUpdated} />
  );
}

function ReanalyzeButton({
  documentId,
  onUpdated,
}: {
  documentId: string;
  onUpdated: (document: DocumentView) => void;
}) {
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      const document = await api<DocumentView>(`/documents/${documentId}/analyze`, { method: "POST" });
      toast.success("Analyse relancée");
      onUpdated(document);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
      setPending(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={() => void run()} disabled={pending}>
      {pending ? (
        <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
      ) : (
        <RotateCcw data-icon="inline-start" aria-hidden="true" />
      )}
      Relancer l&apos;analyse
    </Button>
  );
}

function AnalysisResult({
  document,
  analysis,
  archived,
  onUpdated,
}: {
  document: DocumentView;
  analysis: DocumentAnalysis;
  archived: boolean;
  onUpdated: (document: DocumentView) => void;
}) {
  const userCategory = document.category;
  const [wantsFrench, setWantsFrench] = useState(false);
  const [translating, setTranslating] = useState(false);
  const shown: FrenchSummary = wantsFrench && analysis.french ? analysis.french : analysis;
  const inFrench = shown !== analysis;
  // Arabic analyses read right to left (bullets included); French ones left to right.
  const textDir = analysis.language === "ar" && !inFrench ? "rtl" : "auto";
  const lineHeight = textDir === "rtl" ? "ar-text" : "leading-relaxed";
  const confidence = Math.round(analysis.categoryConfidence * 100);

  /** Asked once: the backend keeps the translation, for everyone. */
  async function showFrench() {
    if (analysis.french) {
      setWantsFrench(true);
      return;
    }
    setTranslating(true);
    try {
      const french = await api<FrenchSummary>(`/documents/${document.id}/french-summary`, { method: "POST" });
      onUpdated({ ...document, analysis: { ...analysis, french } });
      setWantsFrench(true);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setTranslating(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-1.5">
        <h2 className="text-xs font-semibold text-muted-foreground">Catégorie détectée</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{DOCUMENT_CATEGORY_LABELS[analysis.category]}</span>
          <span className="text-muted-foreground">· confiance {confidence} %</span>
          <Badge variant="secondary">{LANGUAGE_LABELS[analysis.language]}</Badge>
        </div>
        {userCategory && userCategory !== analysis.category && (
          <p className="text-xs text-muted-foreground">
            Catégorie enregistrée pour ce document : {DOCUMENT_CATEGORY_LABELS[userCategory]}.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-1.5">
        <div className="flex min-h-7 flex-wrap items-center gap-x-2">
          <h2 className="mr-auto text-xs font-semibold text-muted-foreground">{inFrench ? "Résumé, traduit en français" : "Résumé"}</h2>
          {analysis.language !== "fr" && (
            <Button
              variant="outline"
              size="sm"
              disabled={translating}
              onClick={() => (inFrench ? setWantsFrench(false) : void showFrench())}
            >
              {translating ? (
                <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
              ) : (
                <Languages data-icon="inline-start" aria-hidden="true" />
              )}
              {translating ? "Traduction…" : inFrench ? "Voir l'original" : "Résumé en français"}
            </Button>
          )}
          <CopyButton text={shown.summary} label="Copier le résumé" />
        </div>
        <p className={cn("whitespace-pre-line", lineHeight)} dir={textDir}>
          {shown.summary}
        </p>
      </section>

      {shown.keyPoints.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <div className="flex min-h-7 items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-muted-foreground">Points clés</h2>
            <CopyButton text={shown.keyPoints.map((point) => `- ${point}`).join("\n")} label="Copier les points clés" />
          </div>
          <ul className={cn("flex flex-col gap-1.5", lineHeight)} dir={textDir}>
            {shown.keyPoints.map((point, index) => (
              <li key={index} className="flex gap-2.5">
                {/* One line high, so that the pivot sits in the middle of the first line. */}
                <span className="flex h-[1lh] shrink-0 items-center">
                  <Pivot className="h-1.5 w-auto text-brand-accent" />
                </span>
                <span className="min-w-0">{point}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DocumentDates document={document} dates={analysis.extractedDates} archived={archived} />

      {analysis.truncated && (
        <p className="rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
          Document long : analyse basée sur le début et la fin du texte.
        </p>
      )}

      <p className="flex items-center gap-1.5 border-t border-primary/15 pt-3 text-xs text-muted-foreground">
        <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        Généré par IA, à vérifier · {formatDateTime(analysis.analyzedAt)}
      </p>
    </div>
  );
}
