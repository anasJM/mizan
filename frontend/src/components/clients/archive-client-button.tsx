"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, TriangleAlert } from "lucide-react";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import type { CaseListItem, Client, Paginated } from "@/lib/types";

/**
 * Archive (or restore) a client after a confirmation. Clients are never deleted.
 * Archiving leaves the client's cases as they are; it only stops new ones being opened,
 * so the dialog warns when ongoing cases exist (those the user can access).
 */
export function ArchiveClientButton({
  client,
  onDone,
}: {
  client: Client;
  onDone: (client: Client) => void;
}) {
  const { user } = useCurrentUser();
  const [pending, setPending] = useState(false);
  // null while counting, or when the count failed (the dialog then just doesn't warn).
  const [ongoingCases, setOngoingCases] = useState<number | null>(null);
  const archiving = client.status === "ACTIVE";

  function onOpenChange(open: boolean) {
    if (!open || !archiving) return;
    setOngoingCases(null);
    api<Paginated<CaseListItem>>(`/cases?client=${client.id}&status=ONGOING&limit=1`)
      .then((result) => setOngoingCases(result.total))
      .catch(() => setOngoingCases(null));
  }

  async function run() {
    setPending(true);
    try {
      const updated = await api<Client>(
        `/clients/${client.id}/${archiving ? "archive" : "unarchive"}`,
        { method: "PATCH" },
      );
      toast.success(archiving ? "Client archivé" : "Client restauré");
      onDone(updated);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog onOpenChange={onOpenChange}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={pending}>
          {archiving ? (
            <Archive data-icon="inline-start" aria-hidden="true" />
          ) : (
            <ArchiveRestore data-icon="inline-start" aria-hidden="true" />
          )}
          {archiving ? "Archiver" : "Restaurer"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{archiving ? "Archiver ce client ?" : "Restaurer ce client ?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {archiving
              ? `${client.displayName} n'apparaîtra plus dans la liste des clients actifs et ne pourra plus être modifié. Ses informations et son historique sont conservés ; vous pourrez le restaurer à tout moment.`
              : `${client.displayName} redeviendra un client actif et pourra de nouveau être modifié.`}
          </AlertDialogDescription>
          {archiving && ongoingCases !== null && ongoingCases > 0 && (
            <p className="flex gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                {ongoingCases === 1 ? "Ce client a 1 dossier en cours" : `Ce client a ${ongoingCases} dossiers en cours`}
                {user.role === "ADMIN" ? "" : " parmi ceux qui vous sont assignés"}. Ils ne seront pas modifiés,
                mais aucun nouveau dossier ne pourra être ouvert pour ce client tant qu&apos;il est archivé.
              </span>
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction onClick={() => void run()} variant={archiving ? "destructive" : "default"}>
            {archiving ? "Archiver" : "Restaurer"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
