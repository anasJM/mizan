"use client";

import { useEffect, useState } from "react";
import { ChevronDown, MessageSquarePlus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BidiText } from "@/components/bidi-text";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import type { ConversationListItem, Paginated } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 30;
/** The API's largest page. */
const MAX_LIMIT = 100;

type ListState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; conversations: ConversationListItem[]; total: number };

type ConversationListProps = {
  /** Changes when a conversation was created or continued: the list reloads quietly. */
  version: number;
  selectedId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onDeleted: (id: string) => void;
};

/** The user's own conversations, last used first. Folded behind a button on a phone. */
export function ConversationList({ version, selectedId, onNew, onSelect, onDeleted }: ConversationListProps) {
  const [state, setState] = useState<ListState>({ kind: "loading" });
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [reloadKey, setReloadKey] = useState(0);
  /** On a phone only: the list is always shown from 768 px. */
  const [unfolded, setUnfolded] = useState(false);
  const [toDelete, setToDelete] = useState<ConversationListItem | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<Paginated<ConversationListItem>>(`/assistant/conversations?limit=${limit}`, { signal: controller.signal })
      .then(({ data, total }) => setState({ kind: "ready", conversations: data, total }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = error instanceof ApiError ? error.message : "Une erreur est survenue.";
        // A failed quiet reload keeps the list already on screen.
        setState((current) => (current.kind === "ready" ? current : { kind: "error", message }));
      });
    return () => controller.abort();
  }, [version, limit, reloadKey]);

  async function remove(conversation: ConversationListItem) {
    try {
      await api<void>(`/assistant/conversations/${conversation.id}`, { method: "DELETE" });
      toast.success("Conversation supprimée");
      onDeleted(conversation.id);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
    setReloadKey((key) => key + 1);
  }

  return (
    <aside className="flex min-h-0 flex-col gap-3 rounded-lg border bg-card p-3" aria-label="Conversations">
      <div className="flex gap-2">
        <Button
          variant="outline"
          className="flex-1 justify-between md:hidden"
          aria-expanded={unfolded}
          aria-controls="conversation-list"
          onClick={() => setUnfolded((current) => !current)}
        >
          Mes conversations
          <ChevronDown className={cn("transition-transform", unfolded && "rotate-180")} aria-hidden="true" />
        </Button>
        <Button
          onClick={() => {
            setUnfolded(false);
            onNew();
          }}
          className="md:w-full"
          aria-label="Nouvelle conversation"
        >
          <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />
          Nouvelle<span className="hidden md:inline">conversation</span>
        </Button>
      </div>

      <div
        id="conversation-list"
        className={cn("max-h-56 min-h-0 flex-1 overflow-y-auto md:block md:max-h-none", !unfolded && "hidden")}
      >
        {state.kind === "loading" && (
          <div className="flex flex-col gap-2" aria-busy="true" aria-label="Chargement des conversations">
            {Array.from({ length: 4 }, (_, index) => (
              <Skeleton key={index} className="h-11 w-full" />
            ))}
          </div>
        )}

        {state.kind === "error" && (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
            <p>{state.message}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setState({ kind: "loading" });
                setReloadKey((key) => key + 1);
              }}
            >
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Réessayer
            </Button>
          </div>
        )}

        {state.kind === "ready" && state.conversations.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            Aucune conversation. Vos questions et leurs réponses seront gardées ici, visibles par vous seul.
          </p>
        )}

        {state.kind === "ready" && state.conversations.length > 0 && (
          <ul className="flex flex-col gap-1">
            {state.conversations.map((conversation) => {
              const active = conversation.id === selectedId;
              return (
                <li key={conversation.id} className="group relative">
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    onClick={() => {
                      setUnfolded(false);
                      onSelect(conversation.id);
                    }}
                    className={cn(
                      "flex w-full flex-col gap-0.5 rounded-lg py-2 pr-8 pl-2.5 text-left transition-colors",
                      active ? "bg-accent text-accent-foreground" : "hover:bg-muted",
                    )}
                  >
                    <BidiText truncate className="w-full text-sm font-medium">
                      {conversation.title}
                    </BidiText>
                    <span className="w-full truncate text-xs text-muted-foreground">
                      {conversation.case && `${conversation.case.reference} · `}
                      {formatRelative(conversation.updatedAt)}
                    </span>
                  </button>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    className="absolute top-2 right-1.5 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                    aria-label={`Supprimer la conversation « ${conversation.title} »`}
                    onClick={() => setToDelete(conversation)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
        )}

        {state.kind === "ready" && state.total > state.conversations.length && limit < MAX_LIMIT && (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 w-full"
            onClick={() => setLimit((current) => Math.min(current + PAGE_SIZE, MAX_LIMIT))}
          >
            Voir plus
          </Button>
        )}
      </div>

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette conversation ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les questions et les réponses seront supprimées définitivement. Vos documents ne changent pas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => toDelete && void remove(toDelete)}>
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
