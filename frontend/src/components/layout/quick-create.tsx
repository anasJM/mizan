"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronDown, FileUp, FolderPlus, Plus, UserPlus, type LucideIcon } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { newDraft } from "@/components/calendar/event-draft";
import type { PickedClient } from "@/components/cases/client-picker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Role } from "@/lib/types";

// On every page, so their code is only downloaded when one is opened.
const CaseFormDialog = dynamic(() => import("@/components/cases/case-form-dialog").then((m) => m.CaseFormDialog));
const ClientFormDialog = dynamic(() => import("@/components/clients/client-form-dialog").then((m) => m.ClientFormDialog));
const EventFormDialog = dynamic(() => import("@/components/calendar/event-form-dialog").then((m) => m.EventFormDialog));
const UploadDocumentDialog = dynamic(() =>
  import("@/components/documents/upload-document-dialog").then((m) => m.UploadDocumentDialog),
);
const CommandPalette = dynamic(() => import("@/components/layout/command-palette").then((m) => m.CommandPalette));

export type CreateForm = "case" | "client" | "event" | "document";

type CreateAction = {
  form: CreateForm;
  /** In the "Nouveau" menu, then alone in the palette. */
  short: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
};

const CREATE_ACTIONS: CreateAction[] = [
  { form: "case", short: "Dossier", label: "Nouveau dossier", icon: FolderPlus, roles: ["ADMIN", "LAWYER"] },
  { form: "client", short: "Client", label: "Nouveau client", icon: UserPlus },
  { form: "event", short: "Événement", label: "Nouvel événement", icon: CalendarPlus },
  { form: "document", short: "Document", label: "Téléverser des documents", icon: FileUp },
];

export function createActionsFor(role: Role): CreateAction[] {
  return CREATE_ACTIONS.filter(({ roles }) => !roles || roles.includes(role));
}

type QuickCreateValue = {
  /** `client`: a new case for this client, who can't be changed in the form. */
  openForm: (form: CreateForm, client?: PickedClient) => void;
  openPalette: () => void;
  /** Goes up when an event was added from the top bar: pages that show events load them again. */
  eventsVersion: number;
  /** The same for several documents added at once. */
  documentsVersion: number;
};

const QuickCreateContext = createContext<QuickCreateValue | null>(null);

/**
 * The four creation forms and the command palette (Ctrl/⌘+K), available on every page. A new case,
 * client or document opens on its own page, as from its list; a new event stays where you are.
 */
export function QuickCreateProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [form, setForm] = useState<CreateForm | null>(null);
  // Mounted from their first opening, and kept: the closing animation needs them.
  const [used, setUsed] = useState<CreateForm[]>([]);
  // One object per opening: the event form starts again when it changes.
  const [draft, setDraft] = useState(newDraft);
  const [caseClient, setCaseClient] = useState<PickedClient>();
  const [palette, setPalette] = useState({ open: false, used: false });
  const [eventsVersion, setEventsVersion] = useState(0);
  const [documentsVersion, setDocumentsVersion] = useState(0);

  const openForm = useCallback((next: CreateForm, client?: PickedClient) => {
    setCaseClient(client);
    if (next === "event") setDraft(newDraft());
    setUsed((current) => (current.includes(next) ? current : [...current, next]));
    setForm(next);
  }, []);
  const openPalette = useCallback(() => setPalette({ open: true, used: true }), []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault(); // the browser's own search bar
      // Not over an open form: jumping to another page would lose what was typed in it.
      const dialog = document.querySelector("[role=dialog][data-state=open], [role=alertdialog][data-state=open]");
      setPalette((current) => (current.open ? { ...current, open: false } : dialog ? current : { open: true, used: true }));
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const value = useMemo(
    () => ({ openForm, openPalette, eventsVersion, documentsVersion }),
    [openForm, openPalette, eventsVersion, documentsVersion],
  );
  const dialog = (name: CreateForm) => ({
    open: form === name,
    onOpenChange: (open: boolean) => setForm(open ? name : null),
  });

  return (
    <QuickCreateContext.Provider value={value}>
      {children}
      {used.includes("case") && (
        <CaseFormDialog
          {...dialog("case")}
          kase={null}
          presetClient={caseClient}
          onSaved={({ id }) => router.push(`/dossiers/${id}`)}
        />
      )}
      {used.includes("client") && (
        <ClientFormDialog {...dialog("client")} client={null} onSaved={({ id }) => router.push(`/clients/${id}`)} />
      )}
      {used.includes("event") && (
        <EventFormDialog
          {...dialog("event")}
          event={null}
          draft={draft}
          onSaved={() => setEventsVersion((version) => version + 1)}
        />
      )}
      {used.includes("document") && (
        <UploadDocumentDialog
          {...dialog("document")}
          onUploaded={(documents) => {
            setDocumentsVersion((version) => version + 1);
            router.push(documents.length === 1 ? `/documents/${documents[0].id}` : "/documents");
          }}
        />
      )}
      {palette.used && (
        <CommandPalette open={palette.open} onOpenChange={(open) => setPalette((current) => ({ ...current, open }))} />
      )}
    </QuickCreateContext.Provider>
  );
}

export function useQuickCreate(): QuickCreateValue {
  const value = useContext(QuickCreateContext);
  if (!value) throw new Error("useQuickCreate must be used inside QuickCreateProvider");
  return value;
}

/** "Nouveau" in the top bar. Outlined: the page's own main action is the filled button. */
export function QuickCreateMenu() {
  const { user } = useCurrentUser();
  const { openForm } = useQuickCreate();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label="Nouveau" className="max-sm:w-8 max-sm:p-0 pointer-coarse:max-sm:w-10">
          <Plus data-icon="inline-start" aria-hidden="true" />
          <span className="hidden sm:inline">Nouveau</span>
          <ChevronDown data-icon="inline-end" className="hidden sm:block" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {createActionsFor(user.role).map(({ form, short, icon: Icon }) => (
          <DropdownMenuItem key={form} onSelect={() => openForm(form)}>
            <Icon aria-hidden="true" />
            {short}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
