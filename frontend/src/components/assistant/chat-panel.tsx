"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from "react";
import { FolderOpen, Info, Loader2, RefreshCw, SearchX, SendHorizontal, Sparkles, X } from "lucide-react";
import { CaseName } from "@/components/bidi-text";
import { ChatExchange, QuestionBubble } from "@/components/assistant/chat-exchange";
import { CasePicker, type PickedCase } from "@/components/documents/case-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { ChatResponse, ConversationListItem, ConversationView, Exchange, Feedback } from "@/lib/types";

const MIN_QUESTION_LENGTH = 2;
const MAX_QUESTION_LENGTH = 1000;
/** Answers usually take 2–4 s; after this the page says it is slower than usual. */
const SLOW_AFTER_MS = 8_000;

/** Clickable examples (the demo documents answer them, FR and AR). */
const EXAMPLES = [
  "Quelles sont les prochaines audiences ?",
  "Quel est le loyer mensuel du bail commercial ?",
  "متى الجلسة وفي أي قاعة؟",
];

type PanelState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  /** `conversation` is null for a new one, until its first answer. */
  | { kind: "ready"; conversation: ConversationListItem | null; exchanges: Exchange[] };

/** The question being answered, or that failed (nothing was saved: it can be sent again). */
type Asking = { question: string; error: string | null };

/** A question asked from the passages: this conversation starts with it. */
export type FirstQuestion = { question: string; kase: PickedCase | null };

type ChatPanelProps = {
  /** The conversation to open; null for a new one. Read once: the parent changes `key` to switch. */
  conversationId: string | null;
  /** Read once too. */
  first?: FirstQuestion;
  /** `startedHere`: this panel's first answer, so its conversation has just been created. */
  onAnswered: (conversationId: string, startedHere: boolean) => void;
  /** A new conversation's first question was sent (null: it failed, nothing was saved). */
  onStarting: (start: { question: string; reference: string | null } | null) => void;
  onNew: () => void;
};

/**
 * One conversation: questions, answers with their sources, and the question box. A new
 * conversation can be limited to one case before its first question, not after.
 */
export function ChatPanel({ conversationId, first, onAnswered, onStarting, onNew }: ChatPanelProps) {
  const [openedId] = useState(conversationId);
  const [state, setState] = useState<PanelState>(
    openedId ? { kind: "loading" } : { kind: "ready", conversation: null, exchanges: [] },
  );
  const [retryKey, setRetryKey] = useState(0);
  const [kase, setKase] = useState<PickedCase | null>(first?.kase ?? null);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState<Asking | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openedId) return;
    const controller = new AbortController();
    api<ConversationView>(`/assistant/conversations/${openedId}`, { signal: controller.signal })
      .then(({ exchanges, ...conversation }) => setState({ kind: "ready", conversation, exchanges }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        // 404: deleted, or someone else's; 400: malformed id in the URL.
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          setState({ kind: "not-found" });
        } else {
          setState({ kind: "error", message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
        }
      });
    return () => controller.abort();
  }, [openedId, retryKey]);

  // Keep the last message in view (the welcome text of a new conversation is read from the top).
  const exchangeCount = state.kind === "ready" ? state.exchanges.length : 0;
  useEffect(() => {
    if (exchangeCount === 0 && !asking) return;
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [exchangeCount, asking]);

  const answering = asking !== null && asking.error === null;

  // Sent once: React's development mode runs effects twice.
  const firstQuestion = useRef(first?.question ?? null);
  useEffect(() => {
    const text = firstQuestion.current;
    firstQuestion.current = null;
    if (text) void ask(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the panel appears
  }, []);

  /** Not aborted when the user leaves: the backend finishes and saves the answer anyway. */
  async function ask(text: string) {
    if (state.kind !== "ready" || answering) return;
    const { conversation } = state;
    setAsking({ question: text, error: null });
    if (!conversation) onStarting({ question: text, reference: kase?.reference ?? null });
    try {
      const response = await api<ChatResponse>("/assistant/chat", {
        method: "POST",
        body: {
          question: text,
          ...(conversation ? { conversation: conversation.id } : kase && { case: kase.id }),
        },
      });
      setState((current) =>
        current.kind === "ready"
          ? {
              kind: "ready",
              conversation: response.conversation,
              exchanges: [...current.exchanges, response.exchange],
            }
          : current,
      );
      setPendingCount(response.pendingCount);
      setAsking(null);
      onAnswered(response.conversation.id, conversation === null);
    } catch (error) {
      if (!conversation) onStarting(null);
      setAsking({ question: text, error: error instanceof ApiError ? error.message : "Une erreur est survenue." });
    }
  }

  /** Shown at once; put back as it was when it couldn't be saved. */
  async function rate({ id, feedback: before }: Exchange, feedback: Feedback | null) {
    if (state.kind !== "ready" || !state.conversation) return;
    const show = (value: Feedback | null) =>
      setState((current) =>
        current.kind === "ready"
          ? {
              ...current,
              exchanges: current.exchanges.map((item) => (item.id === id ? { ...item, feedback: value } : item)),
            }
          : current,
      );
    show(feedback);
    try {
      await api<void>(`/assistant/conversations/${state.conversation.id}/exchanges/${id}`, {
        method: "PATCH",
        body: { feedback },
      });
    } catch (error) {
      show(before);
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  function send() {
    const text = question.trim();
    if (text.length < MIN_QUESTION_LENGTH || answering) return;
    setQuestion("");
    void ask(text);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends, Shift+Enter adds a line; not while an input method is composing a character.
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  }

  if (state.kind === "not-found" || state.kind === "error") {
    return (
      <section className="flex min-h-0 flex-col items-center justify-center gap-3 rounded-lg border bg-card p-6 text-center">
        <SearchX className="size-6 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">
          {state.kind === "not-found" ? "Conversation introuvable. Elle a peut-être été supprimée." : state.message}
        </p>
        {state.kind === "not-found" ? (
          <Button variant="outline" size="sm" onClick={onNew}>
            Nouvelle conversation
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setState({ kind: "loading" });
              setRetryKey((key) => key + 1);
            }}
          >
            <RefreshCw data-icon="inline-start" aria-hidden="true" />
            Réessayer
          </Button>
        )}
      </section>
    );
  }

  const conversation = state.kind === "ready" ? state.conversation : null;
  const exchanges = state.kind === "ready" ? state.exchanges : [];
  const isEmpty = state.kind === "ready" && exchanges.length === 0 && asking === null;

  return (
    <section className="flex min-h-0 flex-col rounded-lg border bg-card" aria-label="Conversation">
      <div className="flex min-h-12 flex-wrap items-center gap-2 border-b px-4 py-2 text-sm">
        <FolderOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {state.kind === "loading" ? (
          <Skeleton className="h-4 w-48" />
        ) : conversation || answering ? (
          <CaseLabel conversation={conversation} picked={kase} />
        ) : (
          <>
            <span className="text-muted-foreground">Chercher dans :</span>
            <div className="w-full sm:w-80">
              <CasePicker value={kase} onChange={setKase} allowArchived placeholder="Tous mes dossiers" />
            </div>
            {kase && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setKase(null)}>
                <X data-icon="inline-start" aria-hidden="true" />
                Tous mes dossiers
              </Button>
            )}
          </>
        )}
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        {state.kind === "loading" && (
          <div className="flex flex-col gap-4" aria-busy="true" aria-label="Chargement de la conversation">
            <Skeleton className="ml-auto h-10 w-64" />
            <Skeleton className="h-24 w-full" />
          </div>
        )}
        {isEmpty && <Welcome onExample={(example) => void ask(example)} />}
        <div className="flex flex-col gap-6" aria-live="polite">
          {exchanges.map((exchange) => (
            <ChatExchange
              key={exchange.id}
              exchange={exchange}
              onFeedback={(feedback) => void rate(exchange, feedback)}
            />
          ))}
          {asking && (
            <div className="flex flex-col gap-3">
              <QuestionBubble text={asking.question} />
              {asking.error === null ? (
                <Thinking />
              ) : (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
                  <p className="flex-1">{asking.error}</p>
                  <Button variant="outline" size="sm" onClick={() => void ask(asking.question)}>
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    Réessayer
                  </Button>
                </div>
              )}
            </div>
          )}
          {pendingCount > 0 && !asking && (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {pendingCount === 1
                ? "1 document n'est pas encore indexé : l'IA n'a pas pu le lire."
                : `${pendingCount} documents ne sont pas encore indexés : l'IA n'a pas pu les lire.`}
            </p>
          )}
        </div>
      </div>

      {conversation?.caseLost ? (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">
          Vous n&apos;avez plus accès au dossier de cette conversation : elle ne peut pas être continuée.
        </p>
      ) : (
        <form
          onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
            event.preventDefault();
            send();
          }}
          className="flex items-end gap-2 border-t p-3"
        >
          <Textarea
            dir="auto"
            rows={1}
            value={question}
            maxLength={MAX_QUESTION_LENGTH}
            disabled={state.kind !== "ready"}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Votre question, en français ou en arabe…"
            aria-label="Question"
            className="max-h-40 min-h-9"
          />
          <Button
            type="submit"
            size="icon-lg"
            aria-label="Envoyer"
            disabled={state.kind !== "ready" || answering || question.trim().length < MIN_QUESTION_LENGTH}
          >
            {answering ? <Loader2 className="animate-spin" aria-hidden="true" /> : <SendHorizontal aria-hidden="true" />}
          </Button>
        </form>
      )}
    </section>
  );
}

/** Which documents this conversation searches; fixed since its first question. */
function CaseLabel({ conversation, picked }: { conversation: ConversationListItem | null; picked: PickedCase | null }) {
  if (conversation?.caseLost) return <span className="text-muted-foreground">Dossier non accessible</span>;
  const kase = conversation ? conversation.case : picked;
  return (
    <div className="min-w-0 flex-1">{kase ? <CaseName truncate kase={kase} /> : "Tous mes dossiers"}</div>
  );
}

function Welcome({ onExample }: { onExample: (example: string) => void }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 text-center md:py-6">
      <Sparkles className="size-6 text-primary" aria-hidden="true" />
      <div className="flex max-w-lg flex-col gap-1">
        <p className="font-medium">Posez une question sur vos documents</p>
        <p className="text-sm text-muted-foreground">
          L&apos;IA répond en français ou en arabe, à partir des documents de vos dossiers, et cite ses sources.
          Pour une question sur une affaire précise, choisissez d&apos;abord son dossier.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {EXAMPLES.map((example) => (
          <Button key={example} type="button" variant="outline" size="sm" dir="auto" onClick={() => onExample(example)}>
            {example}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Thinking() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
      {slow ? "Le service d'IA est plus lent que d'habitude, encore un instant…" : "L'IA lit vos documents…"}
    </p>
  );
}
