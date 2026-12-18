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
import type { Client } from "@/lib/types";

/** Archive (or restore) a client after a confirmation. Clients are never deleted. */
export function ArchiveClientButton({
  client,
  onDone,
}: {
  client: Client;
  onDone: (client: Client) => void;
}) {
  const [pending, setPending] = useState(false);
  const archiving = client.status === "ACTIVE";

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
          <AlertDialogTitle>{archiving ? "Archiver ce client ?" : "Restaurer ce client ?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {archiving
              ? `${client.displayName} n'apparaîtra plus dans la liste des clients actifs et ne pourra plus être modifié. Ses informations et son historique sont conservés ; vous pourrez le restaurer à tout moment.`
              : `${client.displayName} redeviendra un client actif et pourra de nouveau être modifié.`}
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
