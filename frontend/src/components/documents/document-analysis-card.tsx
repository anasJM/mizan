"use client";

import { useState } from "react";
import { Clock, Loader2, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatDateTime, formatDay } from "@/lib/format";
import { DOCUMENT_CATEGORY_LABELS, EVENT_TYPE_LABELS, LANGUAGE_LABELS } from "@/lib/labels";
import type { DocumentAnalysis, DocumentView } from "@/lib/types";

type Props = {
  document: DocumentView;
  /** The document's case is archived: no "Relancer l'analyse". */
  archived: boolean;
  /** Polling gave up (the analysis takes unusually long): offer to check again. */
  stalled: boolean;
  onRefresh: () => void;
  /** After "Relancer l'analyse": the document is back in the queue. */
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
        <p className="flex items-center gap-2 font-medium">
          {status === "PROCESSING" ? (
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
          ) : (
            <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
          )}
          {status === "PROCESSING" ? "Analyse en cours…" : "En attente d'analyse…"}
        </p>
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
  return <AnalysisResult analysis={document.analysis} userCategory={document.category} />;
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
  analysis,
  userCategory,
}: {
  analysis: DocumentAnalysis;
  userCategory: DocumentView["category"];
}) {
  // Arabic analyses read right to left (bullets included); French ones left to right.
  const textDir = analysis.language === "ar" ? "rtl" : "auto";
  const confidence = Math.round(analysis.categoryConfidence * 100);

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs text-muted-foreground">Catégorie détectée</h3>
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
        <h3 className="text-xs text-muted-foreground">Résumé</h3>
        <p className="leading-relaxed whitespace-pre-line" dir={textDir}>
          {analysis.summary}
        </p>
      </section>

      {analysis.keyPoints.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="text-xs text-muted-foreground">Points clés</h3>
          <ul className="flex list-disc flex-col gap-1 ps-5" dir={textDir}>
            {analysis.keyPoints.map((point, index) => (
              <li key={index}>{point}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs text-muted-foreground">Dates importantes</h3>
        {analysis.extractedDates.length === 0 ? (
          <p className="text-muted-foreground">Aucune date importante détectée.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {analysis.extractedDates.map((item, index) => (
              <li key={`${item.date}-${index}`} className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <Badge variant={item.suggestedEventType === "HEARING" ? "default" : "outline"}>
                    {EVENT_TYPE_LABELS[item.suggestedEventType]}
                  </Badge>
                  <span className="font-medium">
                    {formatDay(item.date)}
                    {item.time && ` à ${item.time}`}
                  </span>
                </span>
                <span className="text-muted-foreground" dir="auto">
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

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
