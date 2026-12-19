"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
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
import type { DocumentView } from "@/lib/types";

/** Delete a document for good (record and file), after a confirmation. */
export function DeleteDocumentButton({ document, onDeleted }: { document: DocumentView; onDeleted: () => void }) {
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    try {
      await api<void>(`/documents/${document.id}`, { method: "DELETE" });
      toast.success("Document supprimé");
      onDeleted();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
      setPending(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={pending}>
          <Trash2 data-icon="inline-start" aria-hidden="true" />
          Supprimer
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer ce document ?</AlertDialogTitle>
          <AlertDialogDescription>
            « {document.title} » et son fichier seront supprimés définitivement. L&apos;historique du client gardera
            la trace de cette suppression.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction onClick={() => void run()} variant="destructive">
            Supprimer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
