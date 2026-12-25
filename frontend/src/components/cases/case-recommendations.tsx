import Link from "next/link";
import { FileQuestion, FileText, ListChecks, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import { BidiText, isArabic } from "@/components/bidi-text";
import { PivotLoader } from "@/components/brand/pivot";
import type { RecommendationsState } from "@/components/cases/use-case-recommendations";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/format";
import type { CaseRecommendations as Recommendations, CaseSuggestion } from "@/lib/types";
import { cn } from "@/lib/utils";

type Props = {
  state: RecommendationsState;
  /** Archived case: read-only, no analysis. */
  archived: boolean;
  onRun: () => void;
};

const SECTIONS = [
  { key: "nextSteps", title: "Prochaines étapes", icon: ListChecks },
  { key: "missingDocuments", title: "Pièces manquantes", icon: FileQuestion },
  { key: "risks", title: "Points de vigilance", icon: TriangleAlert },
] as const;

/**
 * The "Analyse IA" tab of a case: suggestions from its analysed documents, deadlines and events.
 * Runs only on a click (each run costs an AI call). AI text is shown as plain text, always with
 * "à vérifier"; the links come from our database, not from the AI.
 */
export function CaseRecommendations({ state, archived, onRun }: Props) {
  return (
    <Card className="border-primary/20 bg-accent/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden="true" />
          Suggestions de l&apos;IA
        </CardTitle>
        {state.kind === "ready" && !archived && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={onRun}>
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Relancer
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="text-sm" aria-live="polite" aria-busy={state.kind === "loading"}>
        {archived ? (
          <p className="text-muted-foreground">Ce dossier est archivé : l&apos;analyse IA n&apos;est pas disponible.</p>
        ) : (
          <Body state={state} onRun={onRun} />
        )}
      </CardContent>
    </Card>
  );
}

function Body({ state, onRun }: Pick<Props, "state" | "onRun">) {
  if (state.kind === "idle") {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="max-w-2xl text-muted-foreground">
          L&apos;IA lit les résumés des documents, les échéances et l&apos;agenda du dossier, puis propose les
          prochaines étapes, les pièces qui semblent manquer et les points de vigilance.
        </p>
        <Button onClick={onRun}>
          <Sparkles data-icon="inline-start" aria-hidden="true" />
          Analyser le dossier
        </Button>
      </div>
    );
  }

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-3">
        <PivotLoader label="Analyse du dossier…" showLabel />
        <p className="text-muted-foreground">
          Une dizaine de secondes en général, parfois plus d&apos;une minute. Vous pouvez consulter les autres
          onglets en attendant.
        </p>
        <div className="flex flex-col gap-2" aria-hidden="true">
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-11/12" />
          <Skeleton className="h-3 w-4/5" />
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-destructive">{state.message}</p>
        <Button variant="outline" size="sm" onClick={onRun}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  return <Result result={state.result} />;
}

function Result({ result }: { result: Recommendations }) {
  const notes = readingNotes(result);
  return (
    <div className="flex flex-col gap-6">
      {SECTIONS.map(({ key, title, icon: Icon }) => (
        <section key={key} className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 font-semibold">
            <Icon className="size-4 text-primary" aria-hidden="true" />
            {title}
          </h2>
          {result[key].length === 0 ? (
            <p className="text-muted-foreground">Rien à signaler dans les documents analysés.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {result[key].map((suggestion, index) => (
                <Suggestion key={index} suggestion={suggestion} />
              ))}
            </ul>
          )}
        </section>
      ))}

      {notes.length > 0 && (
        <div className="rounded-md border bg-card px-3 py-2 text-xs text-muted-foreground">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}

      <p className="flex gap-1.5 border-t border-primary/15 pt-3 text-xs text-muted-foreground">
        <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Suggestions générées par IA, à vérifier. Ce n&apos;est pas un avis juridique. ·{" "}
          {result.documentCount > 1 ? `${result.documentCount} documents lus` : "1 document lu"} ·{" "}
          {formatDateTime(result.generatedAt)}
        </span>
      </p>
    </div>
  );
}

function Suggestion({ suggestion }: { suggestion: CaseSuggestion }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-md border bg-card px-3 py-2.5">
      <p className={cn("break-words", isArabic(suggestion.text) ? "ar-text" : "leading-relaxed")} dir="auto">
        {suggestion.text}
      </p>
      {suggestion.documents.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Documents concernés">
          {suggestion.documents.map((document) => (
            <li key={document.id} className="min-w-0">
              <Link
                href={`/documents/${document.id}`}
                className="inline-flex max-w-full items-center gap-1 text-primary hover:underline pointer-coarse:min-h-10"
              >
                <FileText className="size-3.5 shrink-0" aria-hidden="true" />
                <BidiText truncate>{document.title}</BidiText>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** What the AI could not read, so nobody thinks it saw the whole case. */
function readingNotes({ notAnalyzedCount, omittedCount, documentCount }: Recommendations): string[] {
  const notes: string[] = [];
  if (notAnalyzedCount === 1) {
    notes.push("1 document n'est pas analysé (en cours, en échec ou scanné) : l'IA n'a vu que son titre.");
  } else if (notAnalyzedCount > 1) {
    notes.push(
      `${notAnalyzedCount} documents ne sont pas analysés (en cours, en échec ou scannés) : l'IA n'a vu que leurs titres.`,
    );
  }
  if (omittedCount > 0) {
    notes.push(`Dossier volumineux : l'IA a lu les documents les plus récents (${documentCount}) et seulement le titre des autres.`);
  }
  return notes;
}
