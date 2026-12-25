"use client";

import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { CasePicker, type PickedCase } from "@/components/documents/case-picker";
import { MAX_TAGS, TagsInput } from "@/components/documents/tags-input";
import { addFiles, UploadFiles, type UploadItem } from "@/components/documents/upload-files";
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
import { isDemoAccount } from "@/lib/demo-account";
import { DOCUMENT_CATEGORIES, DOCUMENT_CATEGORY_LABELS } from "@/lib/labels";
import type { DocumentCategory, DocumentView } from "@/lib/types";

const NO_CATEGORY = "NONE";

const schema = z.object({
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
  /** Called once, when the form closes, with every document that was added. */
  onUploaded: (documents: DocumentView[]) => void;
};

/** "convocation_audience.pdf" → "convocation audience" (the backend does the same when no title is sent). */
function titleFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/_+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

/**
 * Upload PDF or DOCX files to a case, with an optional category and tags for all of them. One
 * ordinary request per file, one after the other: each has its own checks and its own result, and
 * the server never holds more than one in memory. If some are refused, the form stays open with the
 * reason beside each.
 */
export function UploadDocumentDialog({ open, onOpenChange, fixedCase, onUploaded }: UploadDocumentDialogProps) {
  const { user } = useCurrentUser();
  const [items, setItems] = useState<UploadItem[]>([]);
  const [refused, setRefused] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const pickButton = useRef<HTMLButtonElement>(null);
  const uploaded = useRef<DocumentView[]>([]);
  /** The title we wrote from the file's name: replaced with the file, unlike one the user typed. */
  const autoTitle = useRef("");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setItems([]);
      setRefused([]);
      setSubmitted(false);
    }
  }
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
      reset({ kase: fixedCase ?? null, title: "", category: NO_CATEGORY, tags: [] });
      uploaded.current = [];
      autoTitle.current = "";
    }
  }, [open, fixedCase, reset]);

  const several = items.length > 1;
  const waiting = items.filter(({ status }) => status !== "sent");
  const failed = items.filter(({ status }) => status === "failed").length;
  const someSent = items.some(({ status }) => status === "sent");
  /** Some were added and the refused ones were taken off the list: nothing left to send. */
  const finished = someSent && waiting.length === 0 && !isSubmitting;

  function changeItems(next: UploadItem[]) {
    setItems(next);
    const title = next.length === 1 ? titleFromFileName(next[0].file.name) : "";
    if (getValues("title").trim() === autoTitle.current) {
      setValue("title", title);
      autoTitle.current = title;
    }
  }

  function add(files: File[]) {
    const result = addFiles(items, files);
    changeItems(result.items);
    setRefused(result.refused);
  }

  function close() {
    onOpenChange(false);
    const documents = uploaded.current;
    uploaded.current = [];
    if (documents.length > 0) onUploaded(documents);
  }

  async function send({ file }: UploadItem, values: FormValues) {
    const body = new FormData();
    body.append("file", file);
    body.append("case", values.kase!.id); // the schema already checked it
    if (!several && values.title.trim()) body.append("title", values.title.trim());
    if (values.category !== NO_CATEGORY) body.append("category", values.category);
    for (const tag of values.tags) body.append("tags", tag);
    return api<DocumentView>("/documents", { method: "POST", body });
  }

  async function onSubmit(values: FormValues) {
    if (waiting.length === 0) {
      pickButton.current?.focus();
      return;
    }
    const update = (id: string, change: Partial<UploadItem>) =>
      setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));
    setRefused([]);
    let allSent = true;
    for (const item of waiting) {
      update(item.id, { status: "sending", error: undefined });
      try {
        uploaded.current.push(await send(item, values));
        update(item.id, { status: "sent" });
      } catch (error) {
        allSent = false;
        update(item.id, {
          status: "failed",
          error: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      }
    }
    if (!allSent) return;
    showAdded(uploaded.current);
    close();
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      dirty={waiting.length > 0 || (isDirty && !someSent)}
      saving={isSubmitting}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Téléverser des documents</DialogTitle>
          <DialogDescription>
            {fixedCase && `Dossier ${fixedCase.reference}. `}Le texte est lu à l&apos;envoi, puis analysé par l&apos;IA.
          </DialogDescription>
        </DialogHeader>

        <form
          id="upload-form"
          onSubmit={(event) => {
            setSubmitted(true);
            void handleSubmit(onSubmit)(event);
          }}
          noValidate
        >
          <FieldGroup>
            {isDemoAccount(user) && (
              <p className="rounded-lg bg-warning/10 px-3 py-2 text-sm text-warning">
                Compte de démonstration : n&apos;ajoutez que des documents fictifs. Leur texte est envoyé à des
                services d&apos;IA externes.
              </p>
            )}
            <Field data-invalid={submitted && items.length === 0}>
              <FieldLabel htmlFor="upload-file">Fichiers *</FieldLabel>
              <UploadFiles
                id="upload-file"
                buttonRef={pickButton}
                items={items}
                refused={refused}
                missing={submitted && items.length === 0}
                disabled={isSubmitting}
                onAdd={add}
                onRemove={(id) => changeItems(items.filter((item) => item.id !== id))}
              />
              {failed > 0 && !isSubmitting && (
                <FieldError>
                  {failed > 1 ? `${failed} documents n'ont pas été ajoutés.` : "1 document n'a pas été ajouté."}
                  {someSent && " Les autres sont enregistrés."}
                </FieldError>
              )}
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

            {several ? (
              <p className="text-sm text-muted-foreground">
                Chaque document prend le nom de son fichier. La catégorie et les tags s&apos;appliquent à tous.
              </p>
            ) : (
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
            )}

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

        {/* Not on the button itself: it would lose its name for screen readers. */}
        <p className="sr-only" role="status">
          {isSubmitting && submitLabel(items, true)}
        </p>
        <DialogFooter>
          {!finished && (
            <Button variant="outline" onClick={close} disabled={isSubmitting}>
              {someSent ? "Fermer" : "Annuler"}
            </Button>
          )}
          {finished ? (
            <Button onClick={close}>Terminer</Button>
          ) : (
            <Button type="submit" form="upload-form" disabled={isSubmitting}>
              {isSubmitting && <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />}
              {submitLabel(items, isSubmitting)}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}

function submitLabel(items: UploadItem[], sending: boolean): string {
  if (sending) {
    const position = items.findIndex(({ status }) => status === "sending") + 1;
    return items.length > 1 && position > 0 ? `Envoi ${position} sur ${items.length}…` : "Envoi…";
  }
  if (items.some(({ status }) => status === "failed")) return "Réessayer";
  return items.length > 1 ? `Téléverser ${items.length} documents` : "Téléverser";
}

function showAdded(documents: DocumentView[]) {
  const unread = documents.filter(({ processingStatus }) => processingStatus === "FAILED").length;
  const added = documents.length > 1 ? `${documents.length} documents ajoutés` : "Document ajouté";
  if (unread === documents.length) toast.success(`${added}, mais aucun texte n'a pu être lu`);
  else {
    toast.success(`${added} · analyse IA en cours`, {
      ...(unread > 0 && { description: `${unread} sans texte lisible, donc sans analyse` }),
    });
  }
}
