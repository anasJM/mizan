"use client";

import { useState } from "react";
import { UserCheck, UserX } from "lucide-react";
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
import type { User } from "@/lib/types";

/** Deactivate (or reactivate) an account after a confirmation. Accounts are never deleted. */
export function ToggleActiveButton({ user, onDone }: { user: User; onDone: () => void }) {
  const [pending, setPending] = useState(false);
  const deactivating = user.isActive;

  async function toggle() {
    setPending(true);
    try {
      await api<User>(`/users/${user.id}`, {
        method: "PATCH",
        body: { isActive: !user.isActive },
      });
      toast.success(deactivating ? "Compte désactivé" : "Compte réactivé");
      onDone();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          disabled={pending}
          aria-label={deactivating ? `Désactiver ${user.name}` : `Réactiver ${user.name}`}
          title={deactivating ? "Désactiver" : "Réactiver"}
        >
          {deactivating ? <UserX aria-hidden="true" /> : <UserCheck aria-hidden="true" />}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {deactivating ? "Désactiver ce compte ?" : "Réactiver ce compte ?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {deactivating
              ? `${user.name} ne pourra plus se connecter. Ses données sont conservées et le compte peut être réactivé à tout moment.`
              : `${user.name} pourra de nouveau se connecter.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => void toggle()}
            variant={deactivating ? "destructive" : "default"}
          >
            {deactivating ? "Désactiver" : "Réactiver"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
