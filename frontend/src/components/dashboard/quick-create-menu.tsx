"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, ChevronDown, FileUp, FolderPlus, Plus, UserPlus } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { newDraft } from "@/components/calendar/event-draft";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { CaseFormDialog } from "@/components/cases/case-form-dialog";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import { UploadDocumentDialog } from "@/components/documents/upload-document-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Form = "case" | "client" | "event" | "document";

/**
 * "Nouveau": the four forms of the app, from the dashboard. A new case, client or document opens on
 * its own page, as from its list; a new event stays here and the dashboard refreshes.
 */
export function QuickCreateMenu({ onEventSaved }: { onEventSaved: () => void }) {
  const router = useRouter();
  const { user } = useCurrentUser();
  const canCreateCase = user.role !== "ASSISTANT";
  const [form, setForm] = useState<Form | null>(null);
  // One object per opening: the event form starts again when it changes.
  const [draft, setDraft] = useState(newDraft);
  const dialog = (name: Form) => ({
    open: form === name,
    onOpenChange: (open: boolean) => setForm(open ? name : null),
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className="flex-1 sm:flex-none">
            <Plus data-icon="inline-start" aria-hidden="true" />
            Nouveau
            <ChevronDown data-icon="inline-end" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {canCreateCase && (
            <DropdownMenuItem onSelect={() => setForm("case")}>
              <FolderPlus aria-hidden="true" />
              Dossier
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setForm("client")}>
            <UserPlus aria-hidden="true" />
            Client
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setDraft(newDraft());
              setForm("event");
            }}
          >
            <CalendarPlus aria-hidden="true" />
            Événement
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setForm("document")}>
            <FileUp aria-hidden="true" />
            Document
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {canCreateCase && (
        <CaseFormDialog {...dialog("case")} kase={null} onSaved={({ id }) => router.push(`/dossiers/${id}`)} />
      )}
      <ClientFormDialog {...dialog("client")} client={null} onSaved={({ id }) => router.push(`/clients/${id}`)} />
      <EventFormDialog {...dialog("event")} event={null} draft={draft} onSaved={onEventSaved} />
      <UploadDocumentDialog {...dialog("document")} onUploaded={({ id }) => router.push(`/documents/${id}`)} />
    </>
  );
}
