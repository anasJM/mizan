"use client";

import { useEffect, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { CaseName } from "@/components/bidi-text";
import { useCurrentUser } from "@/components/auth/current-user-provider";
import type { EventDraft } from "@/components/calendar/event-draft";
import { AssigneeChecklist, type AssigneeOption } from "@/components/cases/assignee-checklist";
import { AiDateNotice } from "@/components/documents/ai-date-notice";
import { CasePicker, type PickedCase } from "@/components/documents/case-picker";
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
import { api, ApiError } from "@/lib/api";
import { firmDay, firmInstant, firmTime, formatLongDay } from "@/lib/firm-time";
import { CALENDAR_TYPE_LABELS, EVENT_TYPES, reminderLabel } from "@/lib/labels";
import type { AssignableUser, CalendarEvent, Case, EventType } from "@/lib/types";

const NO_REMINDER = "none";
const ADD_LABELS: Record<EventType, string> = {
  HEARING: "Ajouter l'audience",
  MEETING: "Ajouter le rendez-vous",
  REMINDER: "Ajouter le rappel",
};
/** At the time, 1 hour, 1 day, 2 days and 7 days before. */
const REMINDERS = [0, 60, 1440, 2880, 10_080];

// Same rules as the backend DTOs (backend/src/modules/calendar/dto/).
const TIME = /^\d{2}:\d{2}$/;
const schema = z
  .object({
    type: z.enum(EVENT_TYPES as [EventType, ...EventType[]]),
    title: z.string().trim().min(2, "2 caractères minimum").max(200, "200 caractères maximum"),
    day: z.string().regex(/^20\d{2}-\d{2}-\d{2}$/, "Choisissez une date"),
    startTime: z.string().regex(TIME, "Choisissez une heure"),
    endTime: z.string().regex(TIME).or(z.literal("")),
    /** 0, except when editing an event that ends on a later day. */
    extraDays: z.number(),
    location: z.string().trim().max(200, "200 caractères maximum"),
    participants: z.array(z.string()).max(20, "20 participants maximum"),
    reminder: z.string(),
  })
  .refine((values) => !values.endTime || values.extraDays > 0 || values.endTime > values.startTime, {
    path: ["endTime"],
    message: "La fin doit être après le début",
  });
type FormValues = z.infer<typeof schema>;

type EventFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The event to edit; create mode when null. */
  event: CalendarEvent | null;
  /** Create mode: what the form starts with. Keep the same object while open: a new one refills it. */
  draft: EventDraft;
  onSaved?: (saved: CalendarEvent) => void;
};

/** `allowed`: who can see the picked case, so who can be invited; null without a case. */
type PeopleState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; users: AssignableUser[]; allowed: string[] | null };

/** Create or edit a hearing, meeting or reminder. The case is chosen at creation only. */
export function EventFormDialog({ open, onOpenChange, event, draft, onSaved }: EventFormDialogProps) {
  const { user: actor } = useCurrentUser();
  const [kase, setKase] = useState<PickedCase | null>(null);
  const [people, setPeople] = useState<PeopleState>({ kind: "loading" });
  const [peopleKey, setPeopleKey] = useState(0);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });
  const [type, day, extraDays] = useWatch({ control, name: ["type", "day", "extraDays"] });

  // Fill the form each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    // Resetting the picked case with the form is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setKase(event ? event.case : (draft.case ?? null));
    const reminder = event ? event.reminderMinutesBefore : draft.reminderMinutesBefore;
    const startDay = event ? firmDay(event.start) : draft.day;
    reset({
      type: event?.type ?? draft.type ?? "HEARING",
      title: event?.title ?? draft.title ?? "",
      day: startDay,
      startTime: event ? firmTime(event.start) : draft.startTime,
      endTime: event ? (event.end ? firmTime(event.end) : "") : draft.endTime,
      extraDays: event?.end ? differenceInCalendarDays(parseISO(firmDay(event.end)), parseISO(startDay)) : 0,
      location: event?.location ?? "",
      participants: event?.participants.map((person) => person.id) ?? [],
      reminder: reminder === undefined ? NO_REMINDER : String(reminder),
    });
  }, [open, event, draft, reset]);

  // Who can be invited: everyone, or the people with access to the case.
  const caseId = kase?.id;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    // Loading state before each fetch is intended.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPeople({ kind: "loading" });
    Promise.all([
      api<AssignableUser[]>("/users/assignable", { signal: controller.signal }),
      caseId ? api<Case>(`/cases/${caseId}`, { signal: controller.signal }) : null,
    ])
      .then(([users, found]) =>
        setPeople({
          kind: "ready",
          users,
          allowed: found && [...found.assignedLawyers, ...found.assignedAssistants].map((person) => person.id),
        }),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setPeople({ kind: "error", message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      });
    return () => controller.abort();
  }, [open, caseId, peopleKey]);

  const options = people.kind === "ready" ? toOptions(people.users, people.allowed, event, actor.id) : [];

  async function onSubmit(values: FormValues) {
    const endDay = format(addDays(parseISO(values.day), values.extraDays), "yyyy-MM-dd");
    const end = values.endTime ? firmInstant(endDay, values.endTime) : null;
    const reminder = values.reminder === NO_REMINDER ? null : Number(values.reminder);
    const common = {
      type: values.type,
      title: values.title,
      start: firmInstant(values.day, values.startTime),
      // Someone ticked before the case was picked may not be in the list any more.
      participants: values.participants.filter((id) => options.some((option) => option.id === id)),
    };
    try {
      const saved = event
        ? // Edit: null clears a field. The case never changes.
          await api<CalendarEvent>(`/events/${event.id}`, {
            method: "PATCH",
            body: { ...common, end, location: values.location || null, reminderMinutesBefore: reminder },
          })
        : // Create: empty fields are left out.
          await api<CalendarEvent>("/events", {
            method: "POST",
            body: {
              ...common,
              ...(end && { end }),
              ...(values.location && { location: values.location }),
              ...(reminder !== null && { reminderMinutesBefore: reminder }),
              ...(kase && { case: kase.id }),
              ...(draft.sourceDocument && { sourceDocument: draft.sourceDocument.id }),
            },
          });
      toast.success(event ? "Événement mis à jour" : "Événement ajouté");
      onOpenChange(false);
      onSaved?.(saved);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  // The case is picked outside the form's own fields.
  const casePicked = !event && kase?.id !== draft.case?.id;

  // Keep a saved value that isn't one of our choices (set through the API).
  const saved = event?.reminderMinutesBefore;
  const reminders = saved === undefined || REMINDERS.includes(saved) ? REMINDERS : [...REMINDERS, saved];

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} dirty={isDirty || casePicked} saving={isSubmitting}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{event ? "Modifier l'événement" : "Nouvel événement"}</DialogTitle>
          <DialogDescription>Les heures sont celles du Maroc.</DialogDescription>
        </DialogHeader>

        <form id="event-form" onSubmit={handleSubmit(onSubmit)} noValidate>
          <FieldGroup>
            {!event && draft.sourceDocument && (
              <AiDateNotice documentTitle={draft.sourceDocument.title} timeMissing={!draft.startTime} />
            )}
            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
              <Field>
                <FieldLabel htmlFor="event-type">Type *</FieldLabel>
                <Controller
                  control={control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="event-type" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EVENT_TYPES.map((type) => (
                          <SelectItem key={type} value={type}>
                            {CALENDAR_TYPE_LABELS[type]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              <Field data-invalid={!!errors.title}>
                <FieldLabel htmlFor="event-title">Intitulé *</FieldLabel>
                <Input
                  id="event-title"
                  dir="auto"
                  placeholder="ex. Audience de plaidoirie"
                  aria-invalid={!!errors.title}
                  {...register("title")}
                />
                <FieldError errors={[errors.title]} />
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
              <Field data-invalid={!!errors.day}>
                <FieldLabel htmlFor="event-day">Date *</FieldLabel>
                <Input id="event-day" type="date" aria-invalid={!!errors.day} {...register("day")} />
                <FieldError errors={[errors.day]} />
              </Field>
              <Field data-invalid={!!errors.startTime}>
                <FieldLabel htmlFor="event-start">Début *</FieldLabel>
                <Input id="event-start" type="time" aria-invalid={!!errors.startTime} {...register("startTime")} />
                <FieldError errors={[errors.startTime]} />
              </Field>
              <Field data-invalid={!!errors.endTime}>
                <FieldLabel htmlFor="event-end">Fin</FieldLabel>
                <Input id="event-end" type="time" aria-invalid={!!errors.endTime} {...register("endTime")} />
                <FieldError errors={[errors.endTime]} />
              </Field>
              {extraDays > 0 && /^20\d{2}-\d{2}-\d{2}$/.test(day) && (
                <FieldDescription className="sm:col-span-3">
                  Se termine le {formatLongDay(format(addDays(parseISO(day), extraDays), "yyyy-MM-dd"))}.
                </FieldDescription>
              )}
            </div>

            <Field>
              <FieldLabel htmlFor="event-case">Dossier</FieldLabel>
              {event || draft.case ? (
                <p id="event-case" className="rounded-lg border bg-muted px-3 py-2 text-sm">
                  {kase ? <CaseName kase={kase} /> : "Sans dossier"}
                </p>
              ) : (
                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <CasePicker id="event-case" value={kase} onChange={setKase} placeholder="Sans dossier" />
                  </div>
                  {kase && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setKase(null)}
                      aria-label="Retirer le dossier"
                    >
                      <X aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
              <FieldDescription>
                {kase
                  ? "Visible par toutes les personnes qui ont accès au dossier."
                  : "Visible par son auteur, les participants et les administrateurs."}
              </FieldDescription>
            </Field>

            <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
              <Field data-invalid={!!errors.location}>
                <FieldLabel htmlFor="event-location">Lieu</FieldLabel>
                <Input
                  id="event-location"
                  dir="auto"
                  placeholder="ex. Tribunal de commerce, salle n° 3"
                  aria-invalid={!!errors.location}
                  {...register("location")}
                />
                <FieldError errors={[errors.location]} />
              </Field>
              <Field>
                <FieldLabel htmlFor="event-reminder">Rappel</FieldLabel>
                <Controller
                  control={control}
                  name="reminder"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="event-reminder" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_REMINDER}>Aucun</SelectItem>
                        {reminders.map((minutes) => (
                          <SelectItem key={minutes} value={String(minutes)}>
                            {reminderLabel(minutes)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              {type === "HEARING" && (
                <FieldDescription className="sm:col-span-2">
                  Une audience est toujours rappelée 7 jours et 1 jour avant.
                </FieldDescription>
              )}
            </div>

            <Field data-invalid={!!errors.participants}>
              <FieldLabel>Participants</FieldLabel>
              {people.kind === "loading" && <Skeleton className="h-20 w-full" />}
              {people.kind === "error" && (
                <div className="rounded-lg border px-3 py-4 text-center text-sm">
                  <p className="mb-2 text-muted-foreground">{people.message}</p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setPeopleKey((key) => key + 1)}>
                    <RefreshCw data-icon="inline-start" aria-hidden="true" />
                    Réessayer
                  </Button>
                </div>
              )}
              {people.kind === "ready" && (
                <Controller
                  control={control}
                  name="participants"
                  render={({ field }) => (
                    <AssigneeChecklist
                      idPrefix="event-participant"
                      options={options}
                      selected={field.value ?? []}
                      onChange={field.onChange}
                      emptyText="Aucune personne à inviter."
                    />
                  )}
                />
              )}
              <FieldError errors={[errors.participants]} />
            </Field>
          </FieldGroup>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Annuler
          </Button>
          <Button type="submit" form="event-form" disabled={isSubmitting || people.kind !== "ready"}>
            {isSubmitting && <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />}
            {event ? "Enregistrer" : ADD_LABELS[type ?? "HEARING"]}
          </Button>
        </DialogFooter>
      </DialogContent>
    </FormDialog>
  );
}

/**
 * Active colleagues (with a case: admins and its team), plus the event's current participants,
 * so saving doesn't silently drop someone deactivated or taken off the case since.
 */
function toOptions(
  users: AssignableUser[],
  allowed: string[] | null,
  event: CalendarEvent | null,
  actorId: string,
): AssigneeOption[] {
  const options: AssigneeOption[] = users
    .filter((user) => allowed === null || user.role === "ADMIN" || allowed.includes(user.id))
    .map((user) => ({ id: user.id, name: user.name, note: user.id === actorId ? "vous" : undefined }));
  for (const person of event?.participants ?? []) {
    if (!options.some((option) => option.id === person.id)) {
      options.push({ id: person.id, name: person.name, note: person.isActive ? "n'a plus accès au dossier" : "inactif" });
    }
  }
  return options;
}
