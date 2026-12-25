"use client";

import Link from "next/link";
import { EyeOff, FileText, Sparkles, ThumbsDown, ThumbsUp } from "lucide-react";
import { BidiText, isArabic } from "@/components/bidi-text";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ChatSource, Exchange, Feedback } from "@/lib/types";
import { cn } from "@/lib/utils";

/** The start of the backend's "not found" sentences (backend/src/modules/ai/rag.ts, notFoundAnswer). */
const NOT_FOUND = ["Je ne trouve pas cette information", "لا أجد هذه المعلومة"];

/** A question and its answer. The answer is plain text: React escapes it, only [1] becomes a button. */
export function ChatExchange({
  exchange,
  onFeedback,
}: {
  exchange: Exchange;
  /** Null takes it back. */
  onFeedback: (feedback: Feedback | null) => void;
}) {
  return (
    <article className="flex flex-col gap-3">
      <QuestionBubble text={exchange.question} />
      {exchange.answer === null ? (
        <p className="flex items-start gap-2 rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
          <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Réponse masquée : elle utilise un dossier auquel vous n&apos;avez plus accès.
        </p>
      ) : (
        <Answer
          answer={exchange.answer}
          sources={exchange.sources}
          feedback={exchange.feedback}
          onFeedback={onFeedback}
        />
      )}
    </article>
  );
}

export function QuestionBubble({ text }: { text: string }) {
  return (
    <p
      dir="auto"
      className="ml-auto max-w-[85%] rounded-lg bg-secondary px-4 py-2.5 text-sm break-words whitespace-pre-line"
    >
      {text}
    </p>
  );
}

const passageUrl = (source: ChatSource) => `/documents/${source.documentId}?passage=${source.chunkIndex}`;

/** The answer with its sources and the AI notice: what is pasted elsewhere must keep them. */
function copyText(answer: string, sources: ChatSource[]): string {
  const list = sources.map(
    ({ number, title, case: kase, chunkIndex }) =>
      `[${number}] ${title}${kase ? ` (${kase.reference})` : ""}, passage ${chunkIndex + 1}`,
  );
  return [answer, list.length > 0 && `Sources :\n${list.join("\n")}`, "Généré par IA (Mizan AI), à vérifier."]
    .filter(Boolean)
    .join("\n\n");
}

const FEEDBACKS = [
  { value: "UP", label: "Réponse utile", icon: ThumbsUp },
  { value: "DOWN", label: "Réponse pas utile", icon: ThumbsDown },
] as const;

function Answer({
  answer,
  sources,
  feedback,
  onFeedback,
}: {
  answer: string;
  sources: ChatSource[];
  feedback: Feedback | null;
  onFeedback: (feedback: Feedback | null) => void;
}) {
  const notFound = NOT_FOUND.some((sentence) => answer.startsWith(sentence));
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-accent/40 px-4 py-3">
      <p
        dir="auto"
        className={cn("text-sm break-words whitespace-pre-line", isArabic(answer) ? "ar-text" : "leading-relaxed")}
      >
        {answer.split(/(\[\d{1,2}\])/).map((part, index) => {
          const source = sources.find((item) => part === `[${item.number}]`);
          return source ? <SourceNumber key={index} source={source} /> : part;
        })}
      </p>

      {sources.length > 0 ? (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sources">
          {sources.map((source) => (
            <SourceLink key={source.number} source={source} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          {notFound
            ? "Précisez la question, ou commencez une nouvelle conversation limitée au bon dossier."
            : "L'IA n'a cité aucune source : vérifiez cette réponse dans les documents."}
        </p>
      )}

      <div className="-mb-1 flex flex-wrap items-center gap-x-1">
        <p className="mr-auto flex items-center gap-1.5 py-1 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          Généré par IA, à vérifier
        </p>
        <CopyButton text={copyText(answer, sources)} label="Copier la réponse et ses sources" />
        {FEEDBACKS.map(({ value, label, icon: Icon }) => (
          <Button
            key={value}
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground aria-pressed:bg-primary/10 aria-pressed:text-primary"
            title={label}
            aria-label={label}
            aria-pressed={feedback === value}
            onClick={() => onFeedback(feedback === value ? null : value)}
          >
            <Icon aria-hidden="true" />
          </Button>
        ))}
      </div>
    </div>
  );
}

/** Under the answer: opens the document at the passage. Two passages of one document differ by number. */
function SourceLink({ source }: { source: ChatSource }) {
  const content = (
    <>
      <span className="font-medium text-primary">{source.number}</span>
      <BidiText truncate>{source.title}</BidiText>
      <span className="shrink-0 text-muted-foreground">
        {source.case && `· ${source.case.reference} `}· {source.deleted ? "supprimé" : `passage ${source.chunkIndex + 1}`}
      </span>
    </>
  );
  const className = "inline-flex max-w-full items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs";
  if (source.deleted) return <span className={className}>{content}</span>;
  return (
    <Link href={passageUrl(source)} className={`${className} hover:bg-muted`}>
      {content}
    </Link>
  );
}

/** [1] in the text: the passage the AI read, without leaving the conversation. */
function SourceNumber({ source }: { source: ChatSource }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          dir="ltr"
          aria-label={`Source ${source.number} : ${source.title}`}
          className="mx-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded bg-primary/10 px-1 align-baseline text-xs font-medium text-primary hover:bg-primary/20"
        >
          {source.number}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="w-96 max-w-[90vw] gap-2 p-3">
        <p className="flex items-start gap-1.5 font-medium">
          <FileText className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <BidiText>{source.title}</BidiText>
        </p>
        {source.deleted ? (
          <p className="text-muted-foreground">Ce document a été supprimé.</p>
        ) : (
          <>
            {source.case && (
              <Link href={`/dossiers/${source.case.id}`} className="text-xs text-muted-foreground hover:underline">
                Dossier {source.case.reference}
              </Link>
            )}
            {source.excerpt ? (
              <p
                dir="auto"
                className={cn(
                  "max-h-60 overflow-y-auto rounded-md bg-muted px-3 py-2 text-xs whitespace-pre-line",
                  isArabic(source.excerpt) ? "ar-text" : "leading-relaxed",
                )}
              >
                {source.excerpt}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">Passage indisponible : ouvrez le document.</p>
            )}
            <Link href={passageUrl(source)} className="text-xs font-medium text-primary hover:underline">
              Ouvrir au passage {source.chunkIndex + 1}
            </Link>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
