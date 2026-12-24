"use client";

import { useEffect, useRef } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FileName } from "@/components/bidi-text";
import { CasePicker, type PickedCase } from "@/components/documents/case-picker";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, ApiError } from "@/lib/api";
import { formatFileSize } from "@/lib/format";
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS } from "@/lib/labels";
import type { DocumentCategory, DocumentView } from "@/lib/types";

// Same rules as the backend (backend/src/modules/documents/documents.types.ts).
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = /\.(pdf|docx)$/i;
const NO_CATEGORY = "NONE";

const schema = z.object({
  file: z
    .instanceof(File, { message: "Choisissez un fichier" })
    .refine((file) => ACCEPTED.test(file.name), "Fichiers PDF ou DOCX uniquement")
    .refine((file) => file.size <= MAX_BYTES, "10 Mo maximum"),
  kase: z
    .object({ id: z.string(), reference: z.string(), title: z.string() })
    .nullable()
    .refine((kase) => kase !== null, "Choisissez un dossier"),
  title: z.string().trim().max(200, "200 caractères maximum"),
  category: z.string(),
  tags: z.array(z.string()).max(MAX_TAGS),
});
type FormValues = z.input<typeof schema>;

type UploadDocumentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Uploading from a case page: the case is set and can't be changed.
   * Pass a stable object (useMemo): a new one resets the open form.
   */
  fixedCase?: PickedCase;
  onUploaded: (document: DocumentView) => void;
};

/** "convocation_audience.pdf" → "convocation audience" (the backend does the same when no title is sent). */
function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

/** Upload a PDF or DOCX to a case, with an optional category and tags. */
export function UploadDocumentDialog({ open, onOpenChange, fixedCase, onUploaded }: UploadDocumentDialogProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (open) {
      reset({ file: undefined, kase: fixedCase ?? null, title: "", category: NO_CATEGORY, tags: [] });
      if (fileInput.current) fileInput.current.value = "";
    }
  }, [open, fixedCase, reset]);

  const file = useWatch({ control, name: "file" });

  async function onSubmit(values: FormValues) {
    if (!(values.file instanceof File) || !values.kase) return; // the schema already checked both
    const body = new FormData();
    body.append("file", values.file);
    body.append("case", values.kase.id);
    if (values.title.trim()) body.append("title", values.title.trim());
    if (values.category !== NO_CATEGORY) body.append("category", values.category);
    for (const tag of values.tags) body.append("tags", tag);
    try {
      const document = await api<DocumentView>("/documents", { method: "POST", body });
      toast.success(
        document.processingStatus === "FAILED"
          ? "Document ajouté, mais aucun texte n'a pu être lu"
          : "Document ajouté · analyse IA en cours",
      );
      onOpenChange(false);
      onUploaded(document);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty} saving={isSubmitting}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Téléverser un document</DialogTitle>
          <DialogDescription>
            {fixedCase ? `Dossier ${fixedCase.reference}` : "PDF ou DOCX, 10 Mo maximum."} Le texte est lu à l&apos;envoi.
          </DialogDescription>
        </DialogHeader>

        <form id="upload-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.file}>
              <FieldLabel htmlFor="upload-file">Fichier *</FieldLabel>
              <input
                ref={fileInput}
                id="upload-file"
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={(event) => {
                  const picked = event.target.files?.[0];
                  if (!picked) return;
                  setValue("file", picked, { shouldValidate: true });
                  if (!getValues("title").trim()) setValue("title", titleFromFileName(picked.name));
                }}
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                data-invalid={!!errors.file}
                aria-describedby={errors.file ? "upload-file-error" : undefined}
                className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-6 text-center text-sm transition-colors hover:bg-muted data-[invalid=true]:border-destructive"
              >
                <FileUp className="size-6 text-muted-foreground" aria-hidden="true" />
                {file instanceof File ? (
                  <>
                    <FileName truncate name={file.name} className="font-medium" />
                    <span className="text-xs text-muted-foreground">{formatFileSize(file.size)} · Changer de fichier</span>
                  </>
                ) : (
                  <>
                    <span className="font-medium">Choisir un fichier</span>
                    <span className="text-xs text-muted-foreground">PDF ou DOCX, 10 Mo maximum</span>
                  </>
                )}
              </button>
              <FieldError id="upload-file-error" errors={[errors.file]} />
            </Field>

            {!fixedCase && (
              <Field data-invalid={!!errors.kase}>
                <FieldLabel htmlFor="upload-case">Dossier *</FieldLabel>
                <Controller
                  control={control}
                  name="kase"
                  render={({ field }) => (
                    <CasePicker
                      id="upload-case"
                      value={field.value ?? null}
                      onChange={(kase) => field.onChange(kase)}
                      invalid={!!errors.kase}
                    />
                  )}
                />
                <FieldError errors={[errors.kase]} />
              </Field>
            )}

            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="upload-title">Titre</FieldLabel>
              <Input
                id="upload-title"
                dir="auto"
                placeholder="Le nom du fichier, si vide"
                aria-invalid={!!errors.title}
                {...register("title")}
              />
              <FieldError errors={[errors.title]} />
            </Field>

            <Field>
              <FieldLabel htmlFor="upload-category">Catégorie</FieldLabel>
              <Controller
                control={control}
                name="category"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="upload-category" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CATEGORY}>À déterminer (par l&apos;IA)</SelectItem>
                      {DOCUMENT_CATEGORIES.map((category: DocumentCategory) => (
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
              <FieldLabel htmlFor="upload-tags">Tags</FieldLabel>
              <Controller
                control={control}
                name="tags"
                render={({ field }) => <TagsInput id="upload-tags" value={field.value} onChange={field.onChange} />}
              />
              <FieldDescription>Ex. urgent, bail, original. {MAX_TAGS} maximum.</FieldDescription>
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Annuler
          </Button>
          <Button type="submit" form="upload-form" disabled={isSubmitting}>
            {isSubmitting && <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />}
            {isSubmitting ? "Envoi…" : "Téléverser"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}
