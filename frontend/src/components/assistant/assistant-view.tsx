"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileSearch, MessageSquareText } from "lucide-react";
import { ChatPanel, type FirstQuestion } from "@/components/assistant/chat-panel";
import { ConversationList, type StartedConversation } from "@/components/assistant/conversation-list";
import { PageHeader } from "@/components/page-header";
import { SemanticSearchView } from "@/components/search/semantic-search-view";
import { SegmentedControl } from "@/components/segmented-control";
import { cn } from "@/lib/utils";

const PATH = "/assistant";

type Mode = "answer" | "passages";
const MODES = [
  { value: "answer", label: "Réponse", icon: MessageSquareText },
  { value: "passages", label: "Passages", icon: FileSearch },
] as const;

/** `?c=` the open conversation, `?mode=passages`. The questions themselves are never in the URL. */
function urlOf({ conversation, mode }: { conversation: string | null; mode: Mode }): string {
  const params = new URLSearchParams();
  if (conversation) params.set("c", conversation);
  if (mode === "passages") params.set("mode", mode);
  const query = params.toString();
  return query ? `${PATH}?${query}` : PATH;
}

/**
 * /assistant, the one place to ask the documents a question, in two modes. "Réponse": the user's
 * conversations on the left, the open one on the right. "Passages": the excerpts themselves, without
 * an answer written by the AI. Both stay mounted, so switching loses nothing.
 */
export function AssistantView() {
  const params = useSearchParams();
  const selectedId = params.get("c");
  const mode: Mode = params.get("mode") === "passages" ? "passages" : "answer";
  // The conversation started on this page: `id` is null until its first answer is saved. `first`:
  // the question it starts with, when it comes from the passages.
  const [fresh, setFresh] = useState<{ key: number; id: string | null; first?: FirstQuestion }>({ key: 0, id: null });
  // The latest `fresh.key`, readable from a request started by an older panel.
  const latestKey = useRef(0);
  const [listVersion, setListVersion] = useState(0);
  // Listed as soon as their first question is sent, even if the user looks at another one meanwhile.
  const [started, setStarted] = useState<StartedConversation[]>([]);

  // ChatPanel starts from zero when its key changes. A new conversation keeps its key once saved:
  // the answer on screen stays there instead of being loaded again.
  const isFresh = selectedId === null || selectedId === fresh.id;
  const panelKey = isFresh ? `new-${fresh.key}` : selectedId;

  function startNew(first?: FirstQuestion) {
    latestKey.current += 1;
    setFresh({ key: latestKey.current, id: null, first });
    window.history.pushState(null, "", PATH);
  }

  function handleStarting(start: { question: string; reference: string | null } | null) {
    const { key } = fresh;
    setStarted((current) => [
      ...(start ? [{ key, id: null, title: start.question, reference: start.reference }] : []),
      ...current.filter((item) => item.key !== key),
    ]);
  }

  function handleAnswered(conversationId: string, startedHere: boolean) {
    if (startedHere) {
      setStarted((current) =>
        current.map((item) => (item.key === fresh.key ? { ...item, id: conversationId } : item)),
      );
    }
    setListVersion((version) => version + 1);
    if (!startedHere) return;
    // The answer can arrive after the user moved on: to another new conversation (key), another
    // conversation (?c=) or another page of the app. Then it is only added to the list.
    if (fresh.key !== latestKey.current) return;
    const current = new URLSearchParams(window.location.search);
    if (window.location.pathname !== PATH || current.has("c")) return;
    setFresh({ key: fresh.key, id: conversationId });
    const currentMode = current.get("mode") === "passages" ? "passages" : "answer";
    window.history.replaceState(null, "", urlOf({ conversation: conversationId, mode: currentMode }));
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        // The conversation fits the screen and only it scrolls: the question box stays in view.
        mode === "answer" && "h-[calc(100dvh-6.5rem)] min-h-[32rem] md:h-[calc(100dvh-8rem)] md:min-h-0",
      )}
    >
      <PageHeader title="Assistant IA">
        <SegmentedControl
          label="Mode"
          options={MODES}
          value={mode}
          onChange={(next) =>
            window.history.replaceState(null, "", urlOf({ conversation: selectedId, mode: next }))
          }
        />
      </PageHeader>

      <div
        hidden={mode !== "answer"}
        className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-3 md:grid-cols-[auto_minmax(0,1fr)] md:grid-rows-1 md:gap-4"
      >
        <ConversationList
          started={started}
          version={listVersion}
          selectedId={selectedId}
          onNew={() => startNew()}
          onSelect={(id) => window.history.pushState(null, "", urlOf({ conversation: id, mode }))}
          onDeleted={(id) => {
            setStarted((current) => current.filter((item) => item.id !== id));
            if (id === selectedId) startNew();
          }}
        />
        <ChatPanel
          key={panelKey}
          conversationId={selectedId}
          first={isFresh ? fresh.first : undefined}
          onAnswered={handleAnswered}
          onStarting={handleStarting}
          onNew={() => startNew()}
        />
      </div>

      <div hidden={mode !== "passages"}>
        <SemanticSearchView onAsk={startNew} />
      </div>
    </div>
  );
}
