"use client";

import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";
import { isolate } from "@/components/bidi-text";
import { BulkBar, BulkConfirmDialog, useBulkAction } from "@/components/bulk-actions";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { Client } from "@/lib/types";

const archive = ({ id }: Client) => api(`/clients/${id}/archive`, { method: "PATCH" });
const restore = ({ id }: Client) => api(`/clients/${id}/unarchive`, { method: "PATCH" });
const clients = (count: number, past: string) => (count === 1 ? `1 client ${past}` : `${count} clients ${past}s`);

/** Archives or restores the ticked clients. */
export function ClientsBulkBar({
  selected,
  onClear,
  onDone,
}: {
  selected: Client[];
  onClear: () => void;
  onDone: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const { busy, start } = useBulkAction<Client>({ nameOf: ({ displayName }) => isolate(displayName), onDone });
  const archived = selected.filter(({ status }) => status === "ARCHIVED").length;

  return (
    <BulkBar label={clients(selected.length, "sélectionné")} busy={busy} onClear={onClear}>
      {archived === 0 && (
        <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirming(true)}>
          <Archive data-icon="inline-start" aria-hidden="true" />
          Archiver
        </Button>
      )}
      {archived === selected.length && (
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() =>
            void start({ rows: selected, run: restore, undo: archive, doneText: (count) => clients(count, "restauré") })
          }
        >
          <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
          Restaurer
        </Button>
      )}
      {archived > 0 && archived < selected.length && (
        <span className="text-muted-foreground">Clients actifs et archivés mélangés : aucune action commune.</span>
      )}
      <BulkConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={selected.length === 1 ? "Archiver ce client ?" : `Archiver ces ${selected.length} clients ?`}
        description="Leurs informations deviendront en lecture seule et aucun nouveau dossier ne pourra leur être ouvert. Leurs dossiers en cours ne changent pas ; vous pourrez restaurer ces clients à tout moment."
        action="Archiver"
        onConfirm={() =>
          void start({ rows: selected, run: archive, undo: restore, doneText: (count) => clients(count, "archivé") })
        }
      />
    </BulkBar>
  );
}
