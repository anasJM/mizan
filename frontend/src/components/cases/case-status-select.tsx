"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api, ApiError } from "@/lib/api";
import { CASE_STATUS_LABELS, SETTABLE_CASE_STATUSES } from "@/lib/labels";
import type { Case, CaseStatus } from "@/lib/types";

/** Changes the case status right away (archiving has its own button). */
export function CaseStatusSelect({ kase, onDone }: { kase: Case; onDone: (kase: Case) => void }) {
  const [pending, setPending] = useState(false);

  async function change(status: CaseStatus) {
    if (status === kase.status) return;
    setPending(true);
    try {
      const updated = await api<Case>(`/cases/${kase.id}/status`, { method: "PATCH", body: { status } });
      toast.success(`Statut : ${CASE_STATUS_LABELS[updated.status]}`);
      onDone(updated);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Une erreur est survenue.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Select value={kase.status} onValueChange={(value) => void change(value as CaseStatus)} disabled={pending}>
      <SelectTrigger aria-label="Changer le statut du dossier" className="w-52">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SETTABLE_CASE_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            {CASE_STATUS_LABELS[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
