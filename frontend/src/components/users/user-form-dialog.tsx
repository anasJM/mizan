"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, ApiError } from "@/lib/api";
import { ROLE_LABELS, ROLES } from "@/lib/labels";
import type { Role, User } from "@/lib/types";

const baseSchema = {
  name: z.string().trim().min(2, "Au moins 2 caractères").max(100, "100 caractères maximum"),
  email: z.email("Adresse email invalide"),
  role: z.enum(["ADMIN", "LAWYER", "ASSISTANT"], "Choisissez un rôle"),
};
const createSchema = z.object({
  ...baseSchema,
  password: z.string().min(8, "Au moins 8 caractères").max(128, "128 caractères maximum"),
});
// On edit, an empty password means "keep the current one".
const editSchema = z.object({
  ...baseSchema,
  password: z
    .string()
    .max(128, "128 caractères maximum")
    .refine((value) => value === "" || value.length >= 8, "Au moins 8 caractères"),
});
type FormValues = z.infer<typeof createSchema>;

type UserFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The user to edit; create mode when null. */
  user: User | null;
  /** The signed-in admin: can't change their own role. */
  currentUserId: string;
  onSaved: () => void;
};

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  currentUserId,
  onSaved,
}: UserFormDialogProps) {
  const editing = user !== null;
  const isSelf = user?.id === currentUserId;
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(editing ? editSchema : createSchema) });

  // Fill the form each time the dialog opens.
  useEffect(() => {
    if (open) {
      reset({
        name: user?.name ?? "",
        email: user?.email ?? "",
        role: user?.role ?? ("" as Role),
        password: "",
      });
    }
  }, [open, user, reset]);

  async function onSubmit(values: FormValues) {
    const { password, ...rest } = values;
    const body = password ? { ...rest, password } : rest;
    try {
      if (editing) {
        await api<User>(`/users/${user.id}`, { method: "PATCH", body });
        toast.success("Utilisateur mis à jour");
      } else {
        await api<User>("/users", { method: "POST", body });
        toast.success("Utilisateur créé");
      }
      onOpenChange(false);
      onSaved();
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Une erreur est survenue.";
      if (error instanceof ApiError && error.status === 409) {
        setError("email", { message });
      } else {
        toast.error(message);
      }
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty} saving={isSubmitting}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Modifier l'utilisateur" : "Nouvel utilisateur"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Modifiez les informations du compte."
              : "Le compte pourra se connecter immédiatement avec ce mot de passe."}
          </DialogDescription>
        </DialogHeader>

        <form id="user-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="user-name">Nom complet</FieldLabel>
              <Input id="user-name" aria-invalid={!!errors.name} {...register("name")} />
              <FieldError errors={[errors.name]} />
            </Field>

            <Field data-invalid={!!errors.email}>
              <FieldLabel htmlFor="user-email">Email</FieldLabel>
              <Input
                id="user-email"
                type="email"
                autoComplete="off"
                aria-invalid={!!errors.email}
                {...register("email")}
              />
              <FieldError errors={[errors.email]} />
            </Field>

            <Field data-invalid={!!errors.role}>
              <FieldLabel htmlFor="user-role">Rôle</FieldLabel>
              <Controller
                control={control}
                name="role"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange} disabled={isSelf}>
                    <SelectTrigger id="user-role" aria-invalid={!!errors.role} className="w-full">
                      <SelectValue placeholder="Choisir un rôle" />
                    </SelectTrigger>
                    <SelectContent>
                      {ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {ROLE_LABELS[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {isSelf && (
                <FieldDescription>Vous ne pouvez pas modifier votre propre rôle.</FieldDescription>
              )}
              <FieldError errors={[errors.role]} />
            </Field>

            <Field data-invalid={!!errors.password}>
              <FieldLabel htmlFor="user-password">
                {editing ? "Nouveau mot de passe" : "Mot de passe"}
              </FieldLabel>
              <Input
                id="user-password"
                type="password"
                autoComplete="new-password"
                aria-invalid={!!errors.password}
                {...register("password")}
              />
              <FieldDescription>
                {editing
                  ? "Laissez vide pour conserver le mot de passe actuel."
                  : "8 caractères minimum."}
              </FieldDescription>
              <FieldError errors={[errors.password]} />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="submit" form="user-form" disabled={isSubmitting}>
            {isSubmitting && (
              <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
            )}
            {editing ? "Enregistrer" : "Créer le compte"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}
