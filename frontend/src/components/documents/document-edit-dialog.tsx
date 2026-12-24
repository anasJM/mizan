"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FileName } from "@/components/bidi-text";
import { MAX_TAGS, TagsInput } from "@/components/documents/tags-input";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, ApiError } from "@/lib/api";
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS } from "@/lib/labels";
import type { DocumentView } from "@/lib/types";

const NO_CATEGORY = "NONE";

// Same rules as the backend (backend/src/modules/documents/dto/update-document.dto.ts).
const schema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire").max(200, "200 caractères maximum"),
  category: z.string(),
  tags: z.array(z.string()).max(MAX_TAGS),
});
type FormValues = z.infer<typeof schema>;

type DocumentEditDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: DocumentView;
  onSaved: (document: DocumentView) => void;
};

/** Change a document's title, category and tags (the file itself can't be replaced). */
export function DocumentEditDialog({ open, onOpenChange, document, onSaved }: DocumentEditDialogProps) {
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) {
      reset({ title: document.title, category: document.category ?? NO_CATEGORY, tags: document.tags });
    }
  }, [open, document, reset]);

  async function onSubmit(values: FormValues) {
    try {
      const saved = await api<DocumentView>(`/documents/${document.id}`, {
        method: "PATCH",
        body: {
          title: values.title,
          category: values.category === NO_CATEGORY ? null : values.category,
          tags: values.tags,
        },
      });
      toast.success("Document mis à jour");
      onOpenChange(false);
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty} saving={isSubmitting}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Modifier le document</DialogTitle>
          <DialogDescription>
            <FileName name={document.originalName} />
          </DialogDescription>
        </DialogHeader>

        <form id="document-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="document-title">Titre *</FieldLabel>
              <Input id="document-title" dir="auto" aria-invalid={!!errors.title} {...register("title")} />
              <FieldError errors={[errors.title]} />
            </Field>
            <Field>
              <FieldLabel htmlFor="document-category">Catégorie</FieldLabel>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="document-category" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CATEGORY}>À déterminer (par l&apos;IA)</SelectItem>
                      {DOCUMENT_CATEGORIES.map((category) => (
                        <SelectItem key={category} value={category}>
                          {DOCUMENT_CATEGORY_LABELS[category]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="document-tags">Tags</FieldLabel>
              <Controller
                control={control}
                name="tags"
                render={({ field }) => <TagsInput id="document-tags" value={field.value} onChange={field.onChange} />}
              />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Annuler
          </Button>
          <Button type="submit" form="document-form" disabled={isSubmitting}>
            {isSubmitting && <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />}
            Enregistrer
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}
