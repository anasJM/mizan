"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ChevronDown } from "lucide-react";
import { BulkBar, BulkConfirmDialog, useBulkAction } from "@/components/bulk-actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { api } from "@/lib/api";
import { CASE_STATUS_LABELS, SETTABLE_CASE_STATUSES } from "@/lib/labels";
import type { CaseListItem, CaseStatus } from "@/lib/types";

const setStatus = (id: string, status: CaseStatus) => api(`/cases/${id}/status`, { method: "PATCH", body: { status } });
const archive = ({ id }: CaseListItem) => api(`/cases/${id}/archive`, { method: "PATCH" });
const restore = ({ id }: CaseListItem) => api(`/cases/${id}/unarchive`, { method: "PATCH" });
const cases = (count: number, past: string) => (count === 1 ? `1 dossier ${past}` : `${count} dossiers ${past}s`);

/** Status and archiving for the ticked cases. An archived case is read-only: it can only be restored. */
export function CasesBulkBar({
  selected,
  onClear,
  onDone,
}: {
  selected: CaseListItem[];
  onClear: () => void;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const { busy, start } = useBulkAction<CaseListItem>({ nameOf: ({ reference }) => reference, onDone });
  const archived = selected.filter(({ status }) => status === "ARCHIVED").length;

  function changeStatus(status: CaseStatus) {
    void start({
      rows: selected.filter((kase) => kase.status !== status),
      run: ({ id }) => setStatus(id, status),
      undo: (kase) => setStatus(kase.id, kase.status),
      doneText: (count) => `${cases(count, "modifié")} : ${CASE_STATUS_LABELS[status].toLowerCase()}`,
    });
  }

  return (
    <BulkBar label={cases(selected.length, "sélectionné")} busy={busy} onClear={onClear}>
      {archived === 0 && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" disabled={busy}>
                Changer le statut
                <ChevronDown data-icon="inline-end" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {SETTABLE_CASE_STATUSES.map((status) => (
                <DropdownMenuItem
                  key={status}
                  disabled={selected.every((kase) => kase.status === status)}
                  onSelect={() => changeStatus(status)}
                >
                  {CASE_STATUS_LABELS[status]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
            <Archive data-icon="inline-start" aria-hidden="true" />
            Archiver
          </Button>
        </>
      )}
      {archived === selected.length && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() =>
            void start({ rows: selected, run: restore, undo: archive, doneText: (count) => cases(count, "restauré") })
          }
        >
          <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
          Restaurer
        </Button>
      )}
      {archived > 0 && archived < selected.length && (
        <span className="text-muted-foreground">Dossiers archivés et en cours mélangés : aucune action commune.</span>
      )}
      <BulkConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={selected.length === 1 ? "Archiver ce dossier ?" : `Archiver ces ${selected.length} dossiers ?`}
        description="Ils sortiront des dossiers en cours et ne pourront plus être modifiés. Leurs informations et leur historique sont conservés ; vous pourrez les restaurer à tout moment."
        action="Archiver"
        onConfirm={() =>
          void start({ rows: selected, run: archive, undo: restore, doneText: (count) => cases(count, "archivé") })
        }
      />
    </BulkBar>
  );
}
