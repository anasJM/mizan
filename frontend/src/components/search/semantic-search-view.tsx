"use client";

import { useEffect, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { FileSearch, FileType2, Info, Loader2, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { MarkedText } from "@/components/marked-text";
import { CasePicker, type PickedCase } from "@/components/documents/case-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { DOCUMENT_CATEGORY_LABELS, LANGUAGE_LABELS } from "@/lib/labels";
import type { SearchExcerpt, SemanticSearchHit, SemanticSearchResponse } from "@/lib/types";

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 500;

/** Clickable examples for the first visit (the demo documents answer them, FR and AR). */
const EXAMPLES = [
  "Quelle est la date de la prochaine audience ?",
  "Montant du loyer du bail commercial",
  "موعد الجلسة",
];

type Request = { q: string; kase: PickedCase | null };

type SearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; response: SemanticSearchResponse };

/**
 * The "Passages" mode of the assistant (semantic search): passages close in meaning to the question, in French or Arabic (a French
 * question finds an Arabic passage), only in the user's cases. Runs on submit, not on every
 * keystroke: each search costs an AI call. The question is never put in the URL (the backend
 * takes it in a POST body, to keep it out of logs and history).
 */
export function SemanticSearchView({
  onAsk,
}: {
  /** "Demander une réponse": the same question, to the assistant. */
  onAsk: (request: { question: string; kase: PickedCase | null }) => void;
}) {
  const [question, setQuestion] = useState("");
  const [kase, setKase] = useState<PickedCase | null>(null);
  const [state, setState] = useState<SearchState>({ kind: "idle" });
  const [last, setLast] = useState<Request | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function run(request: Request) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setLast(request);
    setState({ kind: "loading" });
    try {
      const response = await api<SemanticSearchResponse>("/search/semantic", {
        method: "POST",
        body: { q: request.q, ...(request.kase && { case: request.kase.id }) },
        signal: current.signal,
      });
      setState({ kind: "ready", response });
    } catch (error) {
      if (current.signal.aborted) return;
      setState({
        kind: "error",
        message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
      });
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const q = question.trim();
    if (q.length < MIN_QUERY_LENGTH) return;
    void run({ q, kase });
  }

  const tooShort = question.trim().length < MIN_QUERY_LENGTH;

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className="flex flex-col gap-3 rounded-lg border bg-card p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              dir="auto"
              value={question}
              maxLength={MAX_QUERY_LENGTH}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder="Posez une question ou décrivez ce que vous cherchez (français ou arabe)…"
              aria-label="Passages à retrouver"
              className="pl-8"
            />
          </div>
          <Button type="submit" disabled={tooShort || state.kind === "loading"}>
            {state.kind === "loading" ? (
              <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
            ) : (
              <FileSearch data-icon="inline-start" aria-hidden="true" />
            )}
            Rechercher
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Dans :</span>
          <div className="w-full sm:w-80">
            <CasePicker
              value={kase}
              onChange={setKase}
              allowArchived
              placeholder="Tous mes dossiers"
            />
          </div>
          {kase && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setKase(null)}>
              <X data-icon="inline-start" aria-hidden="true" />
              Tous mes dossiers
            </Button>
          )}
        </div>
      </form>

      <SearchBody
        state={state}
        onExample={(example) => {
          setQuestion(example);
          void run({ q: example, kase });
        }}
        onRetry={() => last && void run(last)}
        onAsk={() => last && onAsk({ question: last.q, kase: last.kase })}
      />
    </div>
  );
}

function SearchBody({
  state,
  onExample,
  onRetry,
  onAsk,
}: {
  state: SearchState;
  onExample: (example: string) => void;
  onRetry: () => void;
  onAsk: () => void;
}) {
  if (state.kind === "idle") {
    return (
      <div className="flex flex-col items-center gap-4 py-10 text-center">
        <Sparkles className="size-6 text-primary" aria-hidden="true" />
        <div className="flex max-w-xl flex-col gap-1">
          <p className="font-medium">Retrouvez les passages de vos documents</p>
          <p className="text-sm text-muted-foreground">
            L&apos;IA retrouve les passages qui répondent à votre question, même formulés autrement ou
            dans une autre langue : une question en français trouve aussi les documents en arabe.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {EXAMPLES.map((example) => (
            <Button
              key={example}
              type="button"
              variant="outline"
              size="sm"
              dir="auto"
              onClick={() => onExample(example)}
            >
              {example}
            </Button>
          ))}
        </div>
      </div>
    );
  }

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label="Recherche en cours">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index}>
            <CardHeader>
              <Skeleton className="h-5 w-64" />
              <Skeleton className="h-3 w-40" />
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-11/12" />
              <Skeleton className="h-3 w-4/5" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border bg-card py-12 text-center">
        <p className="text-sm text-muted-foreground">{state.message}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  const { results, weakMatch, pendingCount } = state.response;
  return (
    <div className="flex flex-col gap-4">
      {pendingCount > 0 && (
        <p className="flex items-start gap-2 rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {pendingCount === 1
            ? "1 document n'est pas encore indexé : il n'apparaît pas encore dans les résultats."
            : `${pendingCount} documents ne sont pas encore indexés : ils n'apparaissent pas encore dans les résultats.`}
        </p>
      )}

      {weakMatch && (
        <p className="flex items-start gap-2 rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Aucun passage vraiment proche, résultats à vérifier. Une question plus précise peut aider.
        </p>
      )}

      {results.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border bg-card py-12 text-center">
          <FileSearch className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">
            Aucun passage ne correspond à cette recherche. Essayez d&apos;autres mots, ou tous vos dossiers.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {results.length === 1 ? "1 document" : `${results.length} documents`}, du plus au moins pertinent
            </p>
            <Button variant="outline" size="sm" onClick={onAsk}>
              <Sparkles data-icon="inline-start" aria-hidden="true" />
              Demander une réponse à l&apos;assistant
            </Button>
          </div>
          {results.map((hit) => (
            <ResultCard key={hit.document.id} hit={hit} />
          ))}
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            Passages trouvés par IA (similarité de sens), à vérifier dans le document.
          </p>
        </>
      )}
    </div>
  );
}

function ResultCard({ hit }: { hit: SemanticSearchHit }) {
  const { document } = hit;
  return (
    // The score is in the tooltip only: useful to tune the search, meaningless to a lawyer.
    <Card title={`Similarité : ${hit.score.toFixed(3)}`}>
      <CardHeader className="gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <FileType2
            className={document.fileType === "PDF" ? "size-5 shrink-0 text-destructive/70" : "size-5 shrink-0 text-primary/70"}
            aria-label={document.fileType}
          />
          <Link href={`/documents/${document.id}`} className="font-medium hover:underline">
            <BidiText>{document.title}</BidiText>
          </Link>
          {document.category && <Badge variant="secondary">{DOCUMENT_CATEGORY_LABELS[document.category]}</Badge>}
          {document.language && document.language !== "fr" && (
            <Badge variant="outline">{LANGUAGE_LABELS[document.language]}</Badge>
          )}
        </div>
        {hit.case && (
          <p className="text-xs text-muted-foreground">
            <Link href={`/dossiers/${hit.case.id}`} className="font-medium hover:underline">
              {hit.case.reference}
            </Link>{" "}
            · <BidiText>{hit.case.title}</BidiText>
            {hit.client && (
              <>
                {" · "}
                <BidiText>{hit.client.displayName}</BidiText>
              </>
            )}
          </p>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {hit.excerpts.map((excerpt) => (
          <Excerpt key={excerpt.chunkIndex} documentId={document.id} excerpt={excerpt} />
        ))}
      </CardContent>
    </Card>
  );
}

/**
 * A matching passage: the part that answers best, the question's words highlighted; the whole passage
 * on demand. Without such a part (often another language), its first lines. Plain text.
 */
function Excerpt({ documentId, excerpt }: { documentId: string; excerpt: SearchExcerpt }) {
  const [expanded, setExpanded] = useState(false);
  const { text, focus, matches } = excerpt;
  const long = focus ? focus.start > 0 || focus.end < text.length : text.length > 320;
  const part = !expanded && focus;
  return (
    <div className="rounded-md border-primary/30 bg-accent/40 px-3 py-2 text-sm ltr:border-l-2 rtl:border-r-2" dir="auto">
      <p className={`break-words whitespace-pre-line ${expanded || focus ? "" : "line-clamp-4"}`}>
        {part && part.start > 0 && "… "}
        <MarkedText text={text} ranges={matches} from={part ? part.start : 0} to={part ? part.end : text.length} />
        {part && part.end < text.length && " …"}
      </p>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-primary" dir="ltr">
        <Link href={`/documents/${documentId}?passage=${excerpt.chunkIndex}`} className="hover:underline">
          Ouvrir au passage {excerpt.chunkIndex + 1}
        </Link>
        {long && (
          <button type="button" className="hover:underline" onClick={() => setExpanded(!expanded)}>
            {expanded ? "Réduire" : "Voir tout le passage"}
          </button>
        )}
      </div>
    </div>
  );
}
