"use client";

import { useState } from "react";
import { Archive, ArchiveRestore } from "lucide-react";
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
import type { Case } from "@/lib/types";

/** Archive (or restore) a case after a confirmation. Cases are never deleted. */
export function ArchiveCaseButton({ kase, onDone }: { kase: Case; onDone: (kase: Case) => void }) {
  const [pending, setPending] = useState(false);
  const archiving = kase.status !== "ARCHIVED";

  async function run() {
    setPending(true);
    try {
      const updated = await api<Case>(`/cases/${kase.id}/${archiving ? "archive" : "unarchive"}`, {
        method: "PATCH",
      });
      toast.success(archiving ? "Dossier archivé" : "Dossier restauré");
      onDone(updated);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog>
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
          <AlertDialogTitle>{archiving ? "Archiver ce dossier ?" : "Restaurer ce dossier ?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {archiving
              ? `${kase.reference} sortira des dossiers en cours et ne pourra plus être modifié. Ses informations et son historique sont conservés ; vous pourrez le restaurer à tout moment.`
              : `${kase.reference} retrouvera le statut qu'il avait avant son archivage et pourra de nouveau être modifié.`}
          </AlertDialogDescription>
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
