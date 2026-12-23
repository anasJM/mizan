"use client";

import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChatPanel } from "@/components/assistant/chat-panel";
import { ConversationList } from "@/components/assistant/conversation-list";

const PATH = "/assistant";

/**
 * /assistant: the user's conversations on the left, the open one on the right. The open
 * conversation is in the URL (?c=id), so a reload or the back button keeps it; the questions
 * themselves never are.
 */
export function AssistantView() {
  const selectedId = useSearchParams().get("c");
  // The conversation started on this page: `id` is null until its first answer is saved.
  const [fresh, setFresh] = useState<{ key: number; id: string | null }>({ key: 0, id: null });
  // The latest `fresh.key`, readable from a request started by an older panel.
  const latestKey = useRef(0);
  const [listVersion, setListVersion] = useState(0);

  // ChatPanel starts from zero when its key changes. A new conversation keeps its key once saved:
  // the answer on screen stays there instead of being loaded again.
  const isFresh = selectedId === null || selectedId === fresh.id;
  const panelKey = isFresh ? `new-${fresh.key}` : selectedId;

  function startNew() {
    latestKey.current += 1;
    setFresh({ key: latestKey.current, id: null });
    window.history.pushState(null, "", PATH);
  }

  function handleAnswered(conversationId: string, startedHere: boolean) {
    setListVersion((version) => version + 1);
    if (!startedHere) return;
    // The answer can arrive after the user moved on: to another new conversation (key), another
    // conversation (?c=) or another page of the app. Then it is only added to the list.
    if (fresh.key !== latestKey.current) return;
    const { pathname, search } = window.location;
    if (pathname !== PATH || search !== "") return;
    setFresh({ key: fresh.key, id: conversationId });
    window.history.replaceState(null, "", `${PATH}?c=${conversationId}`);
  }

  return (
    // The page fits the screen and only the conversation scrolls: the question box stays in view.
    <div className="grid h-[calc(100dvh-6.5rem)] min-h-[28rem] grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-3 md:h-[calc(100dvh-8rem)] md:grid-cols-[16rem_minmax(0,1fr)] md:min-h-0 md:grid-rows-1 md:gap-4">
      <ConversationList
        version={listVersion}
        selectedId={selectedId}
        onNew={startNew}
        onSelect={(id) => window.history.pushState(null, "", `${PATH}?c=${id}`)}
        onDeleted={(id) => {
          if (id === selectedId) startNew();
        }}
      />
      <ChatPanel key={panelKey} conversationId={selectedId} onAnswered={handleAnswered} onNew={startNew} />
    </div>
  );
}
