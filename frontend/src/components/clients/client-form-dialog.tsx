"use client";

import { useEffect, type FocusEvent } from "react";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import { BidiText } from "@/components/bidi-text";
import { useExistingClient } from "@/components/clients/use-existing-client";
import { FormDialog } from "@/components/form-dialog";
import { createActionsFor, useQuickCreate } from "@/components/layout/quick-create";
import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { CLIENT_TYPE_LABELS, CLIENT_TYPES } from "@/lib/labels";
import { formatPhone } from "@/lib/phone";
import type { Client, ClientType } from "@/lib/types";

// Same rules as the backend DTOs (backend/src/modules/clients/dto/).
const CIN = /^[A-Za-z]{1,2}\d{1,8}$/;
const ICE = /^\d{15}$/;
const optional = (max: number) => z.string().trim().max(max, `${max} caractères maximum`);
const optionalPattern = (pattern: RegExp, message: string) =>
  z.string().trim().refine((value) => value === "" || pattern.test(value), message);

const schema = z
  .object({
    type: z.enum(["PERSON", "COMPANY"], "Choisissez un type"),
    firstName: optional(80),
    lastName: optional(80),
    companyName: optional(150),
    cin: optionalPattern(CIN, "Format attendu : 1 ou 2 lettres puis des chiffres (ex. BE123456)"),
    ice: optionalPattern(ICE, "L'ICE comporte exactement 15 chiffres"),
    email: z.union([z.literal(""), z.email("Adresse email invalide").max(200, "200 caractères maximum")]),
    phone: optionalPattern(/^[+\d][\d\s().-]{5,29}$/, "Numéro de téléphone invalide"),
    address: optional(200),
    city: optional(100),
    notes: optional(2000),
  })
  .superRefine((values, ctx) => {
    if (values.type === "PERSON") {
      if (!values.firstName) ctx.addIssue({ code: "custom", path: ["firstName"], message: "Le prénom est obligatoire" });
      if (!values.lastName) ctx.addIssue({ code: "custom", path: ["lastName"], message: "Le nom est obligatoire" });
    }
    if (values.type === "COMPANY" && values.companyName.length < 2) {
      ctx.addIssue({ code: "custom", path: ["companyName"], message: "La raison sociale est obligatoire (2 caractères minimum)" });
    }
  });
type FormValues = z.infer<typeof schema>;
type TextField = Exclude<keyof FormValues, "type">;

const TEXT_FIELDS: TextField[] = [
  "firstName",
  "lastName",
  "companyName",
  "cin",
  "ice",
  "email",
  "phone",
  "address",
  "city",
  "notes",
];
/** Fields that don't apply to a type: never sent for it (the API removes them). */
const NOT_FOR_TYPE: Record<ClientType, TextField[]> = {
  PERSON: ["companyName", "ice"],
  COMPANY: ["cin"],
};

type ClientFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The client to edit; create mode when null. */
  client: Client | null;
  onSaved: (client: Client) => void;
};

export function ClientFormDialog({ open, onOpenChange, client, onSaved }: ClientFormDialogProps) {
  const editing = client !== null;
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    setValue,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const [type, cin = "", ice = ""] = useWatch({ control, name: ["type", "cin", "ice"] });
  const isCompany = type === "COMPANY";
  const { user } = useCurrentUser();
  const { openForm } = useQuickCreate();
  const canOpenCase = !editing && createActionsFor(user.role).some(({ form }) => form === "case");

  const [idField, idValue] = isCompany ? (["ice", ice.trim()] as const) : (["cin", cin.trim().toUpperCase()] as const);
  const existing = useExistingClient(
    idField,
    open && (isCompany ? ICE : CIN).test(idValue) ? idValue : null,
    client?.id,
  );

  // Fill the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    reset({
      type: client?.type ?? "PERSON",
      firstName: client?.firstName ?? "",
      lastName: client?.lastName ?? "",
      companyName: client?.companyName ?? "",
      cin: client?.cin ?? "",
      ice: client?.ice ?? "",
      email: client?.email ?? "",
      phone: client?.phone ?? "",
      address: client?.address ?? "",
      city: client?.city ?? "",
      notes: client?.notes ?? "",
    });
  }, [open, client, reset]);

  /** A number that wasn't touched stays as it is stored: opening a form must not change a client. */
  const tidyPhone = (phone: string) => (phone === (client?.phone ?? "") ? phone : formatPhone(phone));

  /** `openCase`: goes on with a new case for this client, over the client's page. */
  async function save(values: FormValues, openCase = false) {
    // Create: leave empty fields out. Edit: send null to clear a field.
    const body: Record<string, string | null> = { type: values.type };
    for (const field of TEXT_FIELDS) {
      const typed = field === "phone" ? tidyPhone(values.phone) : values[field].trim();
      const value = NOT_FOR_TYPE[values.type].includes(field) ? "" : typed;
      if (value) body[field] = value;
      else if (editing) body[field] = null;
    }

    try {
      const saved = editing
        ? await api<Client>(`/clients/${client.id}`, { method: "PATCH", body })
        : await api<Client>("/clients", { method: "POST", body });
      toast.success(editing ? "Client mis à jour" : "Client créé");
      onOpenChange(false);
      onSaved(saved);
      if (openCase) openForm("case", { id: saved.id, displayName: saved.displayName });
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Une erreur est survenue.";
      if (error instanceof ApiError && error.status === 409) {
        setError(message.includes("ICE") ? "ice" : "cin", { message });
      } else {
        toast.error(message);
      }
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty} saving={isSubmitting}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier le client" : "Nouveau client"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Modifiez les informations du client. Chaque modification apparaît dans son historique."
              : "Les champs marqués d'un astérisque sont obligatoires."}
          </DialogDescription>
        </DialogHeader>

        <form id="client-form" onSubmit={handleSubmit((values) => save(values))} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.type}>
              <FieldLabel htmlFor="client-type">Type de client *</FieldLabel>
              <Controller
                control={control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="client-type" aria-invalid={!!errors.type} className="w-full">
                      <SelectValue placeholder="Choisir un type" />
                    </SelectTrigger>
                    <SelectContent>
                      {CLIENT_TYPES.map((clientType) => (
                        <SelectItem key={clientType} value={clientType}>
                          {CLIENT_TYPE_LABELS[clientType]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError errors={[errors.type]} />
            </Field>

            {isCompany && (
              <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
                <Field data-invalid={!!errors.companyName}>
                  <FieldLabel htmlFor="client-company">Raison sociale *</FieldLabel>
                  <Input id="client-company" dir="auto" aria-invalid={!!errors.companyName} {...register("companyName")} />
                  <FieldError errors={[errors.companyName]} />
                </Field>
                <Field data-invalid={!!errors.ice || !!existing}>
                  <FieldLabel htmlFor="client-ice">ICE</FieldLabel>
                  <Input id="client-ice" inputMode="numeric" aria-invalid={!!errors.ice || !!existing} {...register("ice")} />
                  {existing ? <ExistingClient label="Cet ICE" client={existing} /> : <FieldError errors={[errors.ice]} />}
                </Field>
              </div>
            )}

            <FieldSet>
              {isCompany && (
                <>
                  <FieldLegend variant="label">Représentant légal</FieldLegend>
                  <FieldDescription>Facultatif : la personne à contacter dans la société.</FieldDescription>
                </>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={!!errors.firstName}>
                  <FieldLabel htmlFor="client-first-name">Prénom{isCompany ? "" : " *"}</FieldLabel>
                  <Input id="client-first-name" dir="auto" aria-invalid={!!errors.firstName} {...register("firstName")} />
                  <FieldError errors={[errors.firstName]} />
                </Field>
                <Field data-invalid={!!errors.lastName}>
                  <FieldLabel htmlFor="client-last-name">Nom{isCompany ? "" : " *"}</FieldLabel>
                  <Input id="client-last-name" dir="auto" aria-invalid={!!errors.lastName} {...register("lastName")} />
                  <FieldError errors={[errors.lastName]} />
                </Field>
              </div>
            </FieldSet>

            {!isCompany && (
              <Field data-invalid={!!errors.cin || !!existing}>
                <FieldLabel htmlFor="client-cin">CIN</FieldLabel>
                <Input id="client-cin" className="uppercase" aria-invalid={!!errors.cin || !!existing} {...register("cin")} />
                {existing ? <ExistingClient label="Ce CIN" client={existing} /> : <FieldError errors={[errors.cin]} />}
              </Field>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="client-email">Email</FieldLabel>
                <Input id="client-email" type="email" autoComplete="off" aria-invalid={!!errors.email} {...register("email")} />
                <FieldError errors={[errors.email]} />
              </Field>
              <Field data-invalid={!!errors.phone}>
                <FieldLabel htmlFor="client-phone">Téléphone</FieldLabel>
                <Input
                  id="client-phone"
                  type="tel"
                  placeholder="+212 6 12 34 56 78"
                  aria-invalid={!!errors.phone}
                  {...register("phone", {
                    onBlur: (event: FocusEvent<HTMLInputElement>) =>
                      setValue("phone", tidyPhone(event.target.value), { shouldDirty: true }),
                  })}
                />
                <FieldError errors={[errors.phone]} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <Field data-invalid={!!errors.address}>
                <FieldLabel htmlFor="client-address">Adresse</FieldLabel>
                <Input id="client-address" dir="auto" aria-invalid={!!errors.address} {...register("address")} />
                <FieldError errors={[errors.address]} />
              </Field>
              <Field data-invalid={!!errors.city}>
                <FieldLabel htmlFor="client-city">Ville</FieldLabel>
                <Input id="client-city" dir="auto" aria-invalid={!!errors.city} {...register("city")} />
                <FieldError errors={[errors.city]} />
              </Field>
            </div>

            <Field data-invalid={!!errors.notes}>
              <FieldLabel htmlFor="client-notes">Notes</FieldLabel>
              <Textarea id="client-notes" dir="auto" rows={3} aria-invalid={!!errors.notes} {...register("notes")} />
              <FieldError errors={[errors.notes]} />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          {canOpenCase && (
            <Button variant="outline" disabled={isSubmitting} onClick={handleSubmit((values) => save(values, true))}>
              Créer et ouvrir un dossier
            </Button>
          )}
          <Button type="submit" form="client-form" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />}
            {editing ? "Enregistrer" : "Créer le client"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}

/** Opened in another tab: what was typed here stays. */
function ExistingClient({ label, client }: { label: string; client: Client }) {
  return (
    <p role="status" className="text-sm text-destructive">
      {label} est déjà celui de <BidiText className="font-medium">{client.displayName}</BidiText>
      {client.status === "ARCHIVED" && " (client archivé)"}.{" "}
      <Link href={`/clients/${client.id}`} target="_blank" className="font-medium underline underline-offset-4">
        Ouvrir sa fiche
      </Link>
    </p>
  );
}
