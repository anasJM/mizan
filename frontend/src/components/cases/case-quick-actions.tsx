"use client";

import { useState } from "react";
import { CalendarClock, FileUp, Landmark, type LucideIcon } from "lucide-react";
import { newDraft } from "@/components/calendar/event-draft";
import { EventFormDialog } from "@/components/calendar/event-form-dialog";
import { DeadlineFormDialog } from "@/components/cases/deadline-form-dialog";
import type { PickedCase } from "@/components/documents/case-picker";
import { UploadDocumentDialog } from "@/components/documents/upload-document-dialog";
import { Button } from "@/components/ui/button";
import type { Case } from "@/lib/types";

type Action = "document" | "deadline" | "hearing";

/** The three things added most often to a case, on every tab, for those allowed. */
export function CaseQuickActions({
  kase,
  picked,
  onCase,
  onDocument,
  onHearing,
}: {
  kase: Case;
  /** The same object while the case doesn't change (the upload form starts again on a new one). */
  picked: PickedCase;
  /** A deadline was added: the API answers with the case. */
  onCase: (kase: Case) => void;
  onDocument: () => void;
  onHearing: () => void;
}) {
  const [opened, setOpened] = useState<Action | null>(null);
  const [draft, setDraft] = useState(newDraft);
  if (kase.status === "ARCHIVED") return null;

  const { manageDocuments, manageDeadlines, manageEvents } = kase.permissions;
  const actions: { action: Action; allowed: boolean; label: string; short: string; icon: LucideIcon }[] = [
    { action: "document", allowed: manageDocuments, label: "Ajouter un document", short: "Document", icon: FileUp },
    { action: "deadline", allowed: manageDeadlines, label: "Nouvelle échéance", short: "Échéance", icon: CalendarClock },
    { action: "hearing", allowed: manageEvents, label: "Planifier une audience", short: "Audience", icon: Landmark },
  ];
  const dialog = (action: Action) => ({
    open: opened === action,
    onOpenChange: (open: boolean) => setOpened(open ? action : null),
  });

  return (
    <>
      <div className="flex w-full gap-2 sm:w-auto" role="group" aria-label="Ajouter au dossier">
        {actions
          .filter(({ allowed }) => allowed)
          .map(({ action, label, short, icon: Icon }) => (
            <Button
              key={action}
              variant="outline"
              size="sm"
              className="flex-1 sm:flex-none"
              aria-label={label}
              onClick={() => {
                if (action === "hearing") setDraft({ ...newDraft(), type: "HEARING", case: picked });
                setOpened(action);
              }}
            >
              <Icon data-icon="inline-start" aria-hidden="true" />
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </Button>
          ))}
      </div>

      {manageDocuments && <UploadDocumentDialog {...dialog("document")} fixedCase={picked} onUploaded={onDocument} />}
      {manageDeadlines && <DeadlineFormDialog {...dialog("deadline")} kase={kase} deadline={null} onSaved={onCase} />}
      {manageEvents && <EventFormDialog {...dialog("hearing")} event={null} draft={draft} onSaved={onHearing} />}
    </>
  );
}
