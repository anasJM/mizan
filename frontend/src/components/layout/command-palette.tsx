"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Contact, FileText, FolderOpen, Loader2 } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { BidiText, CaseName, isolate } from "@/components/bidi-text";
import { createActionsFor, useQuickCreate } from "@/components/layout/quick-create";
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { api } from "@/lib/api";
import { navItemsFor } from "@/lib/navigation";
import type { CaseListItem, Client, DocumentListItem, Paginated } from "@/lib/types";
import { MAX_SEARCH_LENGTH } from "@/lib/use-list-params";

const MIN_LENGTH = 2;
const DELAY_MS = 250;
const PER_GROUP = 5;

type Found = {
  cases: Paginated<CaseListItem>;
  clients: Paginated<Client>;
  documents: Paginated<DocumentListItem>;
};
/** `query`: the words these results answer. */
type SearchState = { query: string; found: Found | null };

/**
 * Ctrl/⌘+K, or the field of the top bar: jumps to a page, a client, a case or a document, or opens a
 * creation form. The three lists' own endpoints do the search, so only what the user may see comes
 * up; archived clients and cases included.
 */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const { openForm } = useQuickCreate();
  const [text, setText] = useState("");
  const [state, setState] = useState<SearchState>({ query: "", found: null });
  const query = text.trim();
  const searching = open && query.length >= MIN_LENGTH;

  useEffect(() => {
    if (!searching) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const { signal } = controller;
      const search = (path: string) => `${path}limit=${PER_GROUP}&q=${encodeURIComponent(query)}`;
      Promise.all([
        api<Paginated<CaseListItem>>(search("/cases?status=ALL&"), { signal }),
        api<Paginated<Client>>(search("/clients?status=ALL&"), { signal }),
        api<Paginated<DocumentListItem>>(search("/documents?"), { signal }),
      ])
        .then(([cases, clients, documents]) => setState({ query, found: { cases, clients, documents } }))
        .catch(() => {
          if (!signal.aborted) setState({ query, found: null });
        });
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searching, query]);

  function change(next: boolean) {
    onOpenChange(next);
    if (!next) setText("");
  }
  function go(href: string) {
    change(false);
    router.push(href);
  }

  const matches = (label: string) => words(query).every((word) => plain(label).includes(word));
  const pages = navItemsFor(user.role).filter(({ label, keywords }) => matches(`${label} ${keywords ?? ""}`));
  const actions = createActionsFor(user.role).filter(({ label }) => matches(label));
  // The rows of the previous words stay on screen while the new ones load, but can't be chosen:
  // Enter would open something that wasn't asked for.
  const pending = searching && state.query !== query;
  const found = searching ? state.found : null;
  const failed = searching && !pending && state.found === null;
  const nothing =
    searching &&
    !pending &&
    found !== null &&
    found.cases.total + found.clients.total + found.documents.total + pages.length + actions.length === 0;
  /** One key per search: the first row is selected again each time. */
  const row = (id: string) => ({ key: `${state.query} ${id}`, value: id, disabled: pending });

  return (
    <CommandDialog
      open={open}
      onOpenChange={change}
      title="Rechercher ou aller à"
      description="Tapez le nom d'un client, d'un dossier, d'un document ou d'une page, puis choisissez avec les flèches et Entrée."
      className="top-[12vh] sm:max-w-xl"
    >
      {/* shouldFilter off: the server and `matches` do it. */}
      <Command shouldFilter={false} label="Rechercher ou aller à" loop>
        <CommandInput
          dir="auto"
          value={text}
          maxLength={MAX_SEARCH_LENGTH}
          onValueChange={setText}
          placeholder="Client, dossier, document, page…"
        />
        <CommandList className="max-h-[min(26rem,60dvh)]">
          {actions.length > 0 && (
            <CommandGroup heading="Créer">
              {actions.map(({ form, label, icon: Icon }) => (
                <CommandItem
                  key={form}
                  value={`create-${form}`}
                  onSelect={() => {
                    change(false);
                    openForm(form);
                  }}
                >
                  <Icon aria-hidden="true" />
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {pages.length > 0 && (
            <CommandGroup heading="Aller à">
              {pages.map(({ href, label, icon: Icon }) => (
                <CommandItem key={href} value={`page-${href}`} onSelect={() => go(href)}>
                  <Icon aria-hidden="true" />
                  {label}
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {found && found.cases.total > 0 && (
            <CommandGroup heading="Dossiers" className={pending ? "opacity-50" : undefined}>
              {found.cases.data.map((kase) => (
                <CommandItem {...row(kase.id)} key={row(kase.id).key} onSelect={() => go(`/dossiers/${kase.id}`)}>
                  <FolderOpen aria-hidden="true" />
                  <Lines detail={kase.client?.displayName} archived={kase.status === "ARCHIVED"}>
                    <CaseName truncate kase={kase} />
                  </Lines>
                </CommandItem>
              ))}
              <SeeAll
                {...row("all-cases")}
                key={row("all-cases").key}
                total={found.cases.total}
                noun="dossiers"
                onSelect={() => go(`/dossiers?status=ALL&q=${encodeURIComponent(query)}`)}
              />
            </CommandGroup>
          )}
          {found && found.clients.total > 0 && (
            <CommandGroup heading="Clients" className={pending ? "opacity-50" : undefined}>
              {found.clients.data.map((client) => (
                <CommandItem {...row(client.id)} key={row(client.id).key} onSelect={() => go(`/clients/${client.id}`)}>
                  <Contact aria-hidden="true" />
                  <Lines
                    detail={[client.cin ?? client.ice, client.city && isolate(client.city)].filter(Boolean).join(" · ")}
                    archived={client.status === "ARCHIVED"}
                  >
                    <BidiText truncate>{client.displayName}</BidiText>
                  </Lines>
                </CommandItem>
              ))}
              <SeeAll
                {...row("all-clients")}
                key={row("all-clients").key}
                total={found.clients.total}
                noun="clients"
                onSelect={() => go(`/clients?status=ALL&q=${encodeURIComponent(query)}`)}
              />
            </CommandGroup>
          )}
          {found && found.documents.total > 0 && (
            <CommandGroup heading="Documents" className={pending ? "opacity-50" : undefined}>
              {found.documents.data.map((document) => (
                <CommandItem {...row(document.id)} key={row(document.id).key} onSelect={() => go(`/documents/${document.id}`)}>
                  <FileText aria-hidden="true" />
                  <Lines
                    detail={[document.case?.reference, document.client && isolate(document.client.displayName)]
                      .filter(Boolean)
                      .join(" · ")}
                  >
                    <BidiText truncate>{document.title}</BidiText>
                  </Lines>
                </CommandItem>
              ))}
              <SeeAll
                {...row("all-documents")}
                key={row("all-documents").key}
                total={found.documents.total}
                noun="documents"
                onSelect={() => go(`/documents?q=${encodeURIComponent(query)}`)}
              />
            </CommandGroup>
          )}
        </CommandList>
        <p className="flex min-h-8 items-center gap-2 px-3 text-xs text-muted-foreground" role="status">
          {pending && (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Recherche…
            </>
          )}
          {failed && "La recherche n'a pas abouti. Modifiez les mots ou réessayez dans un instant."}
          {nothing && "Aucun résultat. Essayez une partie du nom, une référence ou un mot du document."}
        </p>
      </Command>
    </CommandDialog>
  );
}

function Lines({ children, detail, archived }: { children: ReactNode; detail?: string; archived?: boolean }) {
  return (
    <span className="block min-w-0 flex-1">
      {children}
      {(detail || archived) && (
        <span className="flex text-xs text-muted-foreground">
          {archived && <span className="shrink-0 whitespace-pre">Archivé{detail ? " · " : ""}</span>}
          {detail && <BidiText truncate>{detail}</BidiText>}
        </span>
      )}
    </span>
  );
}

/** Opens the list with the same words, when there is more than what is shown here. */
function SeeAll({
  value,
  disabled,
  total,
  noun,
  onSelect,
}: {
  value: string;
  disabled: boolean;
  total: number;
  noun: string;
  onSelect: () => void;
}) {
  if (total <= PER_GROUP) return null;
  return (
    <CommandItem value={value} disabled={disabled} onSelect={onSelect} className="text-muted-foreground">
      <ArrowRight aria-hidden="true" />
      Voir les {total} {noun}
    </CommandItem>
  );
}

/** Lower case, without accents: "evenement" finds "Nouvel événement". */
function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function words(text: string): string[] {
  return plain(text).split(/\s+/).filter(Boolean);
}
