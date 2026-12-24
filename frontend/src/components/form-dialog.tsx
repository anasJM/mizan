"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog } from "@/components/ui/dialog";

/**
 * A dialog that holds a form. Escape, a click outside and the cross ask before throwing away what
 * was typed, and do nothing while it is being saved. The form's own "Annuler" closes it directly:
 * it can't be pressed by accident the same way.
 */
export function FormDialog({
  open,
  onOpenChange,
  dirty,
  saving,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Something was changed since the form opened. */
  dirty: boolean;
  saving: boolean;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const typingIn = useRef<Element | null>(null);
  // Closed by the form itself (saved): the question must not wait for the next opening.
  if (!open && asking) setAsking(false);

  function handleOpenChange(next: boolean) {
    if (next || (!dirty && !saving)) onOpenChange(next);
    else if (!saving) {
      typingIn.current = document.activeElement;
      setAsking(true);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        {children}
      </Dialog>
      <AlertDialog open={open && asking} onOpenChange={setAsking}>
        <AlertDialogContent
          // The library only gives the focus back to a button that opened it: here, to the field.
          onCloseAutoFocus={() => {
            if (typingIn.current instanceof HTMLElement) typingIn.current.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Abandonner la saisie ?</AlertDialogTitle>
            <AlertDialogDescription>Ce que vous avez saisi ne sera pas enregistré.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la saisie</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => onOpenChange(false)}>
              Abandonner
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
