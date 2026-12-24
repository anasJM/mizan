"use client";

import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { BidiText } from "@/components/bidi-text";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { AssigneeChecklist, type AssigneeOption } from "@/components/cases/assignee-checklist";
import { ClientPicker, type PickedClient } from "@/components/cases/client-picker";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { CASE_TYPE_LABELS, CASE_TYPES } from "@/lib/labels";
import type { Assignee, AssignableUser, Case, CaseType, User } from "@/lib/types";

// Same rules as the backend DTOs (backend/src/modules/cases/dto/).
const optional = (max: number) => z.string().trim().max(max, `${max} caractères maximum`);

const schema = z.object({
  client: z.string().min(1, "Choisissez un client"),
  title: z.string().trim().min(3, "3 caractères minimum").max(200, "200 caractères maximum"),
  type: z.enum(CASE_TYPES as [CaseType, ...CaseType[]], "Choisissez un type"),
  court: optional(150),
  opposingParty: optional(200),
  description: optional(5000),
  assignedLawyers: z.array(z.string()).min(1, "Assignez au moins un avocat"),
  assignedAssistants: z.array(z.string()),
});
type FormValues = z.infer<typeof schema>;
type TextField = "court" | "opposingParty" | "description";
const TEXT_FIELDS: TextField[] = ["court", "opposingParty", "description"];

type CaseFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The case to edit; create mode when null. */
  kase: Case | null;
  /** Create mode from a client page: the client is chosen and can't be changed. */
  presetClient?: PickedClient;
  onSaved: (saved: Case) => void;
};

type UsersState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; users: AssignableUser[] };

export function CaseFormDialog({ open, onOpenChange, kase, presetClient, onSaved }: CaseFormDialogProps) {
  const { user: actor } = useCurrentUser();
  const editing = kase !== null;
  const [pickedClient, setPickedClient] = useState<PickedClient | null>(null);
  const [users, setUsers] = useState<UsersState>({ kind: "loading" });
  const [usersKey, setUsersKey] = useState(0);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  // Fill the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const client = kase?.client ?? presetClient ?? null;
    // Resetting the picked client with the form is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPickedClient(client ? { id: client.id, displayName: client.displayName } : null);
    reset({
      client: client?.id ?? "",
      title: kase?.title ?? "",
      type: kase?.type ?? "CIVIL",
      court: kase?.court ?? "",
      opposingParty: kase?.opposingParty ?? "",
      description: kase?.description ?? "",
      // A lawyer opening a case is always on it (the API adds them anyway).
      assignedLawyers: kase
        ? kase.assignedLawyers.map((lawyer) => lawyer.id)
        : actor.role === "LAWYER"
          ? [actor.id]
          : [],
      assignedAssistants: kase?.assignedAssistants.map((assistant) => assistant.id) ?? [],
    });
  }, [open, kase, presetClient, actor, reset]);

  // Load the people who can be assigned each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUsers({ kind: "loading" });
    api<AssignableUser[]>("/users/assignable", { signal: controller.signal })
      .then((result) => setUsers({ kind: "ready", users: result }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setUsers({
          kind: "error",
          message: error instanceof ApiError ? error.message : "Une erreur est survenue.",
        });
      });
    return () => controller.abort();
  }, [open, usersKey]);

  async function onSubmit(values: FormValues) {
    // Create: leave empty fields out. Edit: send null to clear a field. The client never changes.
    const body: Record<string, string | string[] | null> = {
      title: values.title,
      type: values.type,
      assignedLawyers: values.assignedLawyers,
      assignedAssistants: values.assignedAssistants,
    };
    if (!editing) body.client = values.client;
    for (const field of TEXT_FIELDS) {
      const value = values[field].trim();
      if (value) body[field] = value;
      else if (editing) body[field] = null;
    }

    try {
      const saved = editing
        ? await api<Case>(`/cases/${kase.id}`, { method: "PATCH", body })
        : await api<Case>("/cases", { method: "POST", body });
      toast.success(editing ? "Dossier mis à jour" : `Dossier ${saved.reference} créé`);
      onOpenChange(false);
      onSaved(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  const clientLocked = editing || presetClient !== undefined;
  const lawyerOptions =
    users.kind === "ready"
      ? toOptions(
          users.users.filter((user) => user.role === "LAWYER" || user.role === "ADMIN"),
          kase?.assignedLawyers ?? [],
          actor,
        )
      : [];
  const assistantOptions =
    users.kind === "ready"
      ? toOptions(
          users.users.filter((user) => user.role === "ASSISTANT"),
          kase?.assignedAssistants ?? [],
          actor,
        )
      : [];

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty} saving={isSubmitting}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? `Modifier le dossier ${kase.reference}` : "Nouveau dossier"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Modifiez les informations et l'équipe du dossier."
              : "La référence est attribuée automatiquement. Les champs marqués d'un astérisque sont obligatoires."}
          </DialogDescription>
        </DialogHeader>

        <form id="case-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.client}>
              <FieldLabel htmlFor="case-client">Client *</FieldLabel>
              {clientLocked ? (
                <p id="case-client" className="rounded-lg border bg-muted px-3 py-2 text-sm">
                  <BidiText>{pickedClient?.displayName ?? ""}</BidiText>
                </p>
              ) : (
                <Controller
                  control={control}
                  name="client"
                  render={({ field }) => (
                    <ClientPicker
                      id="case-client"
                      value={pickedClient}
                      invalid={!!errors.client}
                      onChange={(client) => {
                        setPickedClient(client);
                        field.onChange(client.id);
                      }}
                    />
                  )}
                />
              )}
              <FieldError errors={[errors.client]} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <Field data-invalid={!!errors.title}>
                <FieldLabel htmlFor="case-title">Intitulé *</FieldLabel>
                <Input
                  id="case-title"
                  dir="auto"
                  placeholder="ex. Litige bail commercial"
                  aria-invalid={!!errors.title}
                  {...register("title")}
                />
                <FieldError errors={[errors.title]} />
              </Field>
              <Field data-invalid={!!errors.type}>
                <FieldLabel htmlFor="case-type">Type *</FieldLabel>
                <Controller
                  control={control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="case-type" aria-invalid={!!errors.type} className="w-full">
                        <SelectValue placeholder="Choisir" />
                      </SelectTrigger>
                      <SelectContent>
                        {CASE_TYPES.map((caseType) => (
                          <SelectItem key={caseType} value={caseType}>
                            {CASE_TYPE_LABELS[caseType]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError errors={[errors.type]} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.court}>
                <FieldLabel htmlFor="case-court">Juridiction</FieldLabel>
                <Input
                  id="case-court"
                  dir="auto"
                  placeholder="ex. Tribunal de commerce de Casablanca"
                  aria-invalid={!!errors.court}
                  {...register("court")}
                />
                <FieldError errors={[errors.court]} />
              </Field>
              <Field data-invalid={!!errors.opposingParty}>
                <FieldLabel htmlFor="case-opposing">Partie adverse</FieldLabel>
                <Input id="case-opposing" dir="auto" aria-invalid={!!errors.opposingParty} {...register("opposingParty")} />
                <FieldError errors={[errors.opposingParty]} />
              </Field>
            </div>

            <Field data-invalid={!!errors.description}>
              <FieldLabel htmlFor="case-description">Description</FieldLabel>
              <Textarea id="case-description" dir="auto" rows={3} aria-invalid={!!errors.description} {...register("description")} />
              <FieldError errors={[errors.description]} />
            </Field>

            {users.kind === "loading" && (
              <div className="flex flex-col gap-2" aria-busy="true">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-20 w-full" />
              </div>
            )}

            {users.kind === "error" && (
              <div className="rounded-lg border px-3 py-4 text-center text-sm">
                <p className="mb-2 text-muted-foreground">{users.message}</p>
                <Button type="button" variant="outline" size="sm" onClick={() => setUsersKey((key) => key + 1)}>
                  <RefreshCw data-icon="inline-start" aria-hidden="true" />
                  Réessayer
                </Button>
              </div>
            )}

            {users.kind === "ready" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.assignedLawyers}>
                  <FieldLabel>Avocats *</FieldLabel>
                  <Controller
                    control={control}
                    name="assignedLawyers"
                    render={({ field }) => (
                      <AssigneeChecklist
                        idPrefix="case-lawyer"
                        options={lawyerOptions}
                        selected={field.value}
                        onChange={field.onChange}
                        emptyText="Aucun avocat actif."
                      />
                    )}
                  />
                  <FieldError errors={[errors.assignedLawyers]} />
                </Field>
                <Field>
                  <FieldLabel>Assistants</FieldLabel>
                  <Controller
                    control={control}
                    name="assignedAssistants"
                    render={({ field }) => (
                      <AssigneeChecklist
                        idPrefix="case-assistant"
                        options={assistantOptions}
                        selected={field.value}
                        onChange={field.onChange}
                        emptyText="Aucun assistant actif."
                      />
                    )}
                  />
                </Field>
                <FieldDescription className="sm:col-span-2">
                  Seuls les administrateurs et les personnes assignées voient ce dossier.
                </FieldDescription>
              </div>
            )}
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="submit" form="case-form" disabled={isSubmitting || users.kind !== "ready"}>
            {isSubmitting && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />}
            {editing ? "Enregistrer" : "Créer le dossier"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}

/**
 * Active users plus anyone already assigned but now deactivated (kept, marked
 * "inactif", so saving doesn't drop them silently). A lawyer can't untick themselves.
 */
function toOptions(users: AssignableUser[], current: Assignee[], actor: User): AssigneeOption[] {
  const options: AssigneeOption[] = users.map((user) => ({
    id: user.id,
    name: user.name,
    note: user.id === actor.id ? "vous" : user.role === "ADMIN" ? "administrateur" : undefined,
    locked: actor.role === "LAWYER" && user.id === actor.id,
  }));
  for (const assignee of current) {
    if (!options.some((option) => option.id === assignee.id)) {
      options.push({ id: assignee.id, name: assignee.name, note: assignee.isActive ? undefined : "inactif" });
    }
  }
  return options;
}
