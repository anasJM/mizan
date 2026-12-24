"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AiDateNotice } from "@/components/documents/ai-date-notice";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import type { Case, Deadline } from "@/lib/types";

// Same rules as the backend DTOs (backend/src/modules/cases/dto/create-deadline.dto.ts).
const schema = z.object({
  title: z.string().trim().min(2, "2 caractères minimum").max(200, "200 caractères maximum"),
  dueDate: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/, "Choisissez une date"),
});
type FormValues = z.infer<typeof schema>;

/** A deadline found by the AI in a document, to check before adding it. */
export type DeadlineDraft = { title: string; dueDate: string; documentTitle: string };

type DeadlineFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kase: Pick<Case, "id" | "reference">;
  /** The deadline to edit; add mode when null. */
  deadline: Deadline | null;
  /** Add mode: what the form starts with. Keep the same object while open: a new one refills it. */
  draft?: DeadlineDraft;
  onSaved?: (kase: Case) => void;
};

/** Add a deadline to a case, or change its title and day. */
export function DeadlineFormDialog({ open, onOpenChange, kase, deadline, draft, onSaved }: DeadlineFormDialogProps) {
  const editing = deadline !== null;
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  // Fill the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const start = deadline ?? draft;
    reset({ title: start?.title ?? "", dueDate: start?.dueDate ?? "" });
  }, [open, deadline, draft, reset]);

  async function onSubmit(values: FormValues) {
    try {
      const saved = editing
        ? await api<Case>(`/cases/${kase.id}/deadlines/${deadline.id}`, { method: "PATCH", body: values })
        : await api<Case>(`/cases/${kase.id}/deadlines`, { method: "POST", body: values });
      toast.success(editing ? "Échéance mise à jour" : "Échéance ajoutée");
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty} saving={isSubmitting}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier l'échéance" : "Nouvelle échéance"}</DialogTitle>
          <DialogDescription>Dossier {kase.reference}</DialogDescription>
        </DialogHeader>

        <form id="deadline-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            {!editing && draft && <AiDateNotice documentTitle={draft.documentTitle} />}
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="deadline-title">Intitulé *</FieldLabel>
              <Input
                id="deadline-title"
                dir="auto"
                placeholder="ex. Dépôt des conclusions"
                aria-invalid={!!errors.title}
                {...register("title")}
              />
              <FieldError errors={[errors.title]} />
            </Field>
            <Field data-invalid={!!errors.dueDate}>
              <FieldLabel htmlFor="deadline-date">Date *</FieldLabel>
              <Input id="deadline-date" type="date" aria-invalid={!!errors.dueDate} {...register("dueDate")} />
              <FieldError errors={[errors.dueDate]} />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Annuler
          </Button>
          <Button type="submit" form="deadline-form" disabled={isSubmitting}>
            {isSubmitting && <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />}
            {editing ? "Enregistrer" : "Ajouter l'échéance"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}
