"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { Bell, Clock, FileText, FolderOpen, Loader2, MapPin, Pencil, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { BidiText, CaseName } from "@/components/bidi-text";
import { eventPlaces, type CalendarItem } from "@/components/calendar/calendar-items";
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
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api";
import { firmDay, firmTime, formatLongDay } from "@/lib/firm-time";
import { deadlineState } from "@/lib/format";
import { CALENDAR_TYPE_LABELS, reminderLabel } from "@/lib/labels";
import type { CalendarEvent } from "@/lib/types";

type EventDetailsDialogProps = {
  /** The event or deadline to show; closed when null. */
  item: CalendarItem | null;
  onClose: () => void;
  onEdit: (event: CalendarEvent) => void;
  onDeleted: () => void;
};

/** An event with "Modifier" and "Supprimer" for those allowed; a deadline with a link to its case. */
export function EventDetailsDialog({ item, onClose, onEdit, onDeleted }: EventDetailsDialogProps) {
  // Keeps showing the last item while the dialog fades out.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) setShown(item);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove(event: CalendarEvent) {
    setDeleting(true);
    try {
      await api<void>(`/events/${event.id}`, { method: "DELETE" });
      toast.success("Événement supprimé");
      onDeleted();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setDeleting(false);
    }
  }

  if (!shown) return null;
  const event = shown.kind === "event" ? shown.event : null;
  const kase = shown.kind === "event" ? shown.event.case : shown.deadline.case;
  const places = event ? eventPlaces(event) : [];
  const type = event ? CALENDAR_TYPE_LABELS[event.type] : CALENDAR_TYPE_LABELS.DEADLINE;

  return (
    <>
      <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogDescription>{type}</DialogDescription>
            <DialogTitle className="leading-snug break-words">
              <BidiText>{shown.title}</BidiText>
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-3 text-sm">
            <Row icon={<Clock />}>
              {shown.kind === "event" ? (
                <EventTimes event={shown.event} />
              ) : (
                <>
                  <p className="first-letter:uppercase">{formatLongDay(shown.deadline.dueDate)}</p>
                  <DeadlineStatus deadline={shown.deadline} />
                </>
              )}
            </Row>
            {places.length > 0 && (
              <Row icon={<MapPin />}>
                {places.map((place) => (
                  <p key={place} className="break-words">
                    <BidiText>{place}</BidiText>
                  </p>
                ))}
              </Row>
            )}
            {kase && (
              <Row icon={<FolderOpen />}>
                <Link href={`/dossiers/${kase.id}`} className="hover:underline">
                  <CaseName kase={kase} />
                </Link>
                {kase.status === "ARCHIVED" && (
                  <p className="text-xs text-muted-foreground">Dossier archivé : lecture seule</p>
                )}
              </Row>
            )}
            {event?.sourceDocument && (
              <Row icon={<FileText />}>
                <p className="break-words">
                  Créé depuis :{" "}
                  <Link href={`/documents/${event.sourceDocument.id}`} className="hover:underline">
                    <BidiText>{event.sourceDocument.title}</BidiText>
                  </Link>
                </p>
              </Row>
            )}
            {event && event.participants.length > 0 && (
              <Row icon={<Users />}>
                <p>
                  {event.participants
                    .map((person) => (person.isActive ? person.name : `${person.name} (inactif)`))
                    .join(", ")}
                </p>
              </Row>
            )}
            {event?.reminderMinutesBefore !== undefined && (
              <Row icon={<Bell />}>
                <p>{reminderLabel(event.reminderMinutesBefore)}</p>
              </Row>
            )}
            {event ? (
              event.createdBy && <p className="text-xs text-muted-foreground">Ajouté par {event.createdBy.name}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Une échéance se modifie dans son dossier, onglet « Échéances ».
              </p>
            )}
          </div>

          <DialogFooter>
            {event?.permissions.manage ? (
              <>
                <Button variant="outline" onClick={() => setConfirming(true)} disabled={deleting}>
                  {deleting ? (
                    <Loader2 data-icon="inline-start" className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 data-icon="inline-start" aria-hidden="true" />
                  )}
                  Supprimer
                </Button>
                <Button onClick={() => onEdit(event)} disabled={deleting}>
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Modifier
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={onClose}>
                Fermer
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirming && item !== null} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet événement ?</AlertDialogTitle>
            <AlertDialogDescription>
              « <BidiText>{shown.title}</BidiText> » sera retiré du calendrier de toutes les personnes qui le voient.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => event && void remove(event)}>
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 text-muted-foreground [&>svg]:size-4" aria-hidden="true">
        {icon}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function EventTimes({ event }: { event: CalendarEvent }) {
  const day = firmDay(event.start);
  const endDay = event.end ? firmDay(event.end) : day;
  if (event.end && endDay !== day) {
    return (
      <p>
        Du {formatLongDay(day)} à {firmTime(event.start)} au {formatLongDay(endDay)} à {firmTime(event.end)}
      </p>
    );
  }
  return (
    <>
      <p className="first-letter:uppercase">{formatLongDay(day)}</p>
      <p className="tabular-nums">
        {firmTime(event.start)}
        {event.end && ` – ${firmTime(event.end)}`}
      </p>
    </>
  );
}

function DeadlineStatus({ deadline }: { deadline: { dueDate: string; done: boolean } }) {
  const state = deadlineState(deadline);
  if (state === "done") return <p className="text-muted-foreground">Terminée</p>;
  if (state === "overdue") return <p className="font-medium text-destructive">En retard</p>;
  return null;
}
