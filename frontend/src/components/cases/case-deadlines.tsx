"use client";

import { useState } from "react";
import { CalendarClock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BidiText, isolate } from "@/components/bidi-text";
import { DeadlineFormDialog } from "@/components/cases/deadline-form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { api, ApiError } from "@/lib/api";
import { cn } from "cn";
import { DEADLINE_STATE_STYLES, deadlineState, dueLabel, formatDay } from "@/lib/format";
import type { Case, Deadline } from "@/lib/types";

/** Long enough to read the message and reach "Annuler". */
const UNDO_MS = 10_000;

/**
 * The "Échéances" tab: deadlines to do (by day, overdue in red, the next 7 days in amber),
 * then the done ones. Admins and everyone assigned manage them, unless the case is archived.
 */
export function CaseDeadlines({ kase, onChanged }: { kase: Case; onChanged: (kase: Case) => void }) {
  const canManage = kase.permissions.manageDeadlines && kase.status !== "ARCHIVED";
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Deadline | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const todo = kase.deadlines.filter((deadline) => !deadline.done);
  const done = kase.deadlines.filter((deadline) => deadline.done);

  async function run(deadline: Deadline, request: () => Promise<Case>, success: string) {
    setPendingId(deadline.id);
    try {
      onChanged(await request());
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPendingId(null);
    }
  }

  function toggle(deadline: Deadline) {
    void run(
      deadline,
      () =>
        api<Case>(`/cases/${kase.id}/deadlines/${deadline.id}`, {
          method: "PATCH",
          body: { done: !deadline.done },
        }),
      deadline.done ? "Échéance rouverte" : "Échéance terminée",
    );
  }

  /** Deleted at once, with a way back: a question before every deletion is soon clicked without reading. */
  async function remove(deadline: Deadline) {
    setPendingId(deadline.id);
    try {
      onChanged(await api<Case>(`/cases/${kase.id}/deadlines/${deadline.id}`, { method: "DELETE" }));
      toast.success("Échéance supprimée", {
        description: isolate(deadline.title),
        duration: UNDO_MS,
        action: { label: "Annuler", onClick: () => void restore(deadline) },
      });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPendingId(null);
    }
  }

  /** Added again as it was: the API has no "undelete". */
  async function restore({ title, dueDate, done }: Deadline) {
    try {
      const before = new Set(kase.deadlines.map(({ id }) => id));
      let restored = await api<Case>(`/cases/${kase.id}/deadlines`, { method: "POST", body: { title, dueDate } });
      const added = restored.deadlines.find((deadline) => !before.has(deadline.id) && deadline.title === title);
      if (done && added) {
        restored = await api<Case>(`/cases/${kase.id}/deadlines/${added.id}`, { method: "PATCH", body: { done } });
      }
      onChanged(restored);
      toast.success("Échéance rétablie", { description: isolate(title) });
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    }
  }

  function row(deadline: Deadline) {
    const state = deadlineState(deadline);
    const label = dueLabel(deadline, state);
    const busy = pendingId === deadline.id;
    return (
      <li key={deadline.id} className="flex items-center gap-3 py-3" aria-busy={busy}>
        <Checkbox
          checked={deadline.done}
          disabled={!canManage || busy}
          onCheckedChange={() => toggle(deadline)}
          aria-label={deadline.done ? `Rouvrir « ${deadline.title} »` : `Marquer « ${deadline.title} » comme terminée`}
        />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm break-words", deadline.done && "text-muted-foreground line-through")}>
            <BidiText>{deadline.title}</BidiText>
          </p>
          <p className={cn("text-xs", DEADLINE_STATE_STYLES[state])}>
            {formatDay(deadline.dueDate)}
            {label && <span className="font-medium"> · {label}</span>}
          </p>
        </div>
        {canManage && (
          <div className="flex shrink-0 gap-1">
            {!deadline.done && (
              <Button
                variant="ghost"
                size="icon-sm"
                disabled={busy}
                onClick={() => {
                  setEditing(deadline);
                  setFormOpen(true);
                }}
                aria-label={`Modifier « ${deadline.title} »`}
              >
                <Pencil aria-hidden="true" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              onClick={() => void remove(deadline)}
              aria-label={`Supprimer « ${deadline.title} »`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        )}
      </li>
    );
  }

  return (
    <Card>
      <CardHeader className={cn(!canManage && kase.deadlines.length === 0 && "hidden")}>
        {kase.deadlines.length > 0 && <CardTitle>À faire ({todo.length})</CardTitle>}
        {canManage && (
          <CardAction>
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              Ajouter une échéance
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {kase.deadlines.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <CalendarClock className="size-8 text-muted-foreground" aria-hidden="true" />
            <p className="font-medium">Aucune échéance</p>
            <p className="text-sm text-muted-foreground">
              {canManage
                ? "Ajoutez les dates à ne pas manquer : dépôt de conclusions, délai d'appel, relance…"
                : "Aucune date à suivre pour ce dossier."}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {todo.length === 0 ? (
              <p className="text-sm text-muted-foreground">Toutes les échéances sont terminées.</p>
            ) : (
              <ul className="divide-y">{todo.map(row)}</ul>
            )}
            {done.length > 0 && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">Terminées ({done.length})</p>
                <ul className="divide-y">{done.map(row)}</ul>
              </div>
            )}
          </div>
        )}
      </CardContent>

      {canManage && (
        <DeadlineFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          kase={kase}
          deadline={editing}
          onSaved={onChanged}
        />
      )}
    </Card>
  );
}
