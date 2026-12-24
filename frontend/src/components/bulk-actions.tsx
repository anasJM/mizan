"use client";

import { useState, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";
import { toast } from "sonner";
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
import { Checkbox } from "@/components/ui/checkbox";
import { ApiError } from "@/lib/api";

const PARALLEL_REQUESTS = 4;

/** The rows ticked on the page shown. Another page, search or filter (`listKey`) unticks them all. */
export function useSelection<Row extends { id: string }>(listKey: string, rows: Row[]) {
  const [ticked, setTicked] = useState({ listKey, ids: [] as string[] });
  if (ticked.listKey !== listKey) setTicked({ listKey, ids: [] });
  const { ids } = ticked;
  return {
    selected: rows.filter(({ id }) => ids.includes(id)),
    toggle: (id: string) =>
      setTicked({ listKey, ids: ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id] }),
    toggleAll: (all: boolean) => setTicked({ listKey, ids: all ? rows.map(({ id }) => id) : [] }),
    clear: () => setTicked({ listKey, ids: [] }),
  };
}

/** In the table's header cell: ticks or unticks the whole page. */
export function SelectAllCheckbox({
  selected,
  total,
  onChange,
}: {
  selected: number;
  total: number;
  onChange: (all: boolean) => void;
}) {
  return (
    <Checkbox
      className="align-middle"
      aria-label="Tout sélectionner sur cette page"
      disabled={total === 0}
      checked={selected === 0 ? false : selected === total ? true : "indeterminate"}
      onCheckedChange={() => onChange(selected < total)}
    />
  );
}

/** Takes the place of the list's summary while rows are ticked. `children`: the actions. */
export function BulkBar({
  label,
  busy,
  onClear,
  children,
}: {
  /** "3 dossiers sélectionnés" */
  label: string;
  busy: boolean;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label="Actions sur la sélection"
      className="flex min-h-8 flex-wrap items-center gap-2 text-sm"
    >
      <p className="mr-2 font-medium" role="status">
        {label}
      </p>
      {children}
      <Button variant="ghost" size="sm" onClick={onClear} disabled={busy}>
        {busy ? (
          <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden="true" />
        ) : (
          <X data-icon="inline-start" aria-hidden="true" />
        )}
        {busy ? "En cours…" : "Désélectionner"}
      </Button>
    </div>
  );
}

export type BulkAction<Row> = {
  rows: Row[];
  run: (row: Row) => Promise<unknown>;
  /** "3 dossiers archivés" */
  doneText: (count: number) => string;
  /** Puts one row back as it was: gives the message an "Annuler" button. */
  undo?: (row: Row) => Promise<unknown>;
};

/**
 * Runs an action on each row with the same request as the row's own page, so the backend checks the
 * rights on every one of them. What was refused is named, and the rest is done.
 */
export function useBulkAction<Row>({ nameOf, onDone }: { nameOf: (row: Row) => string; onDone: () => void }) {
  const [busy, setBusy] = useState(false);

  async function start({ rows, run, doneText, undo }: BulkAction<Row>) {
    setBusy(true);
    const { done, failed } = await runAll(rows, run);
    setBusy(false);
    const refused = failed.length === 1 ? "1 élément non modifié" : `${failed.length} éléments non modifiés`;
    const reasons = failed
      .slice(0, 3)
      .map(({ row, message }) => `${nameOf(row)} : ${message}`)
      .join(" · ");
    if (done.length === 0) {
      toast.error(refused, { duration: 10_000, description: reasons });
    } else {
      // One message for both: a second one would cover the "Annuler" button of the first.
      const show = failed.length > 0 ? toast.warning : toast.success;
      show(doneText(done.length), {
        duration: 10_000,
        ...(failed.length > 0 && { description: `${refused}. ${reasons}` }),
        ...(undo && {
          action: {
            label: "Annuler",
            onClick: () => void start({ rows: done, run: undo, doneText: () => "Modification annulée" }),
          },
        }),
      });
    }
    onDone();
  }

  return { busy, start };
}

async function runAll<Row>(rows: Row[], run: (row: Row) => Promise<unknown>) {
  const done: Row[] = [];
  const failed: { row: Row; message: string }[] = [];
  const queue = [...rows];
  async function worker() {
    for (let row = queue.shift(); row !== undefined; row = queue.shift()) {
      try {
        await run(row);
        done.push(row);
      } catch (error) {
        failed.push({ row, message: error instanceof ApiError ? error.message : "Une erreur est survenue." });
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL_REQUESTS }, worker));
  return { done, failed };
}

/** The question before archiving several rows. */
export function BulkConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  action,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
