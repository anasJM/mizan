import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  FileText,
  FolderPlus,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { formatDateTime, formatRelative } from "@/lib/format";
import {
  ACTIVITY_ACTION_LABELS,
  CASE_ACTIVITY_LABELS,
  CASE_FIELD_LABELS,
  CASE_STATUS_LABELS,
  CLIENT_FIELD_LABELS,
  DOCUMENT_ACTIVITY_LABELS,
  EVENT_ACTIVITY_LABELS,
  EVENT_FIELD_LABELS,
} from "@/lib/labels";
import type { ActivityAction, ActivityEntry, CaseStatus } from "@/lib/types";

const ACTION_ICONS: Record<ActivityAction, LucideIcon> = {
  CREATED: Plus,
  UPDATED: Pencil,
  ARCHIVED: Archive,
  UNARCHIVED: ArchiveRestore,
  STATUS_CHANGED: RefreshCw,
  CASE_OPENED: FolderPlus,
  DOCUMENT_ADDED: FileText,
  DELETED: Trash2,
};

const statusLabel = (status: string) => CASE_STATUS_LABELS[status as CaseStatus] ?? status;

/** Where the entry's label links: the document (if it still may exist), else its case. */
function labelHref(entry: ActivityEntry, caseId?: string): string | undefined {
  if (entry.entityType === "DOCUMENT") {
    return entry.action === "DELETED" ? undefined : `/documents/${entry.entityId}`;
  }
  return entry.caseId && entry.caseId !== caseId ? `/dossiers/${entry.caseId}` : undefined;
}

/** Title, changed fields and status change of an entry, in French, by what it is about. */
function describe(entry: ActivityEntry): { title: string; fields: string[]; change?: string } {
  const isCase = entry.entityType === "CASE";
  const isEvent = entry.entityType === "EVENT";
  const title =
    (isCase && CASE_ACTIVITY_LABELS[entry.action]) ||
    (entry.entityType === "DOCUMENT" && DOCUMENT_ACTIVITY_LABELS[entry.action]) ||
    (isEvent && EVENT_ACTIVITY_LABELS[entry.action]) ||
    ACTIVITY_ACTION_LABELS[entry.action];
  const fieldLabels = isCase ? CASE_FIELD_LABELS : isEvent ? EVENT_FIELD_LABELS : CLIENT_FIELD_LABELS;
  const fields = entry.details?.fields?.map((field) => fieldLabels[field] ?? field) ?? [];
  const { from, to } = entry.details ?? {};
  let change: string | undefined;
  if (entry.action === "STATUS_CHANGED" && from && to) change = `${statusLabel(from)} → ${statusLabel(to)}`;
  else if (entry.action === "UNARCHIVED" && isCase && to) change = `Statut rétabli : ${statusLabel(to)}`;
  return { title, fields, change };
}

/** "Document ajouté": what happened, without its details. */
export function activityTitle(entry: ActivityEntry): string {
  return describe(entry).title;
}

/**
 * Entries of the activity journal, newest first: a client's history, a case's or the dashboard's
 * latest ones. `caseId`: shown on that case's page, where its own name would only repeat the title.
 */
export function ActivityTimeline({ entries, caseId }: { entries: ActivityEntry[]; caseId?: string }) {
  return (
    <ol className="relative flex flex-col gap-5 before:absolute before:top-2 before:bottom-2 before:left-3.5 before:w-px before:bg-border">
      {entries.map((entry) => {
        const Icon = ACTION_ICONS[entry.action];
        const { title, fields, change } = describe(entry);
        const label = entry.entityType === "CASE" && entry.entityId === caseId ? undefined : entry.details?.label;
        const href = labelHref(entry, caseId);
        return (
          <li key={entry.id} className="relative flex gap-3">
            <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm font-medium">
                {title}
                {label && (
                  <span className="font-normal">
                    {" · "}
                    {href ? (
                      <Link href={href} className="hover:underline">
                        <BidiText>{label}</BidiText>
                      </Link>
                    ) : (
                      <BidiText>{label}</BidiText>
                    )}
                  </span>
                )}
              </p>
              {change && <p className="text-sm text-muted-foreground">{change}</p>}
              {fields.length > 0 && (
                <p className="text-sm text-muted-foreground">Champs modifiés : {fields.join(", ")}</p>
              )}
              <p className="text-xs text-muted-foreground">
                {/* On the client's own page, its name would only repeat the title. */}
                {entry.client && (
                  <>
                    <Link href={`/clients/${entry.client.id}`} className="hover:underline">
                      <BidiText>{entry.client.displayName}</BidiText>
                    </Link>
                    {" · "}
                  </>
                )}
                par <BidiText>{entry.user?.name ?? "un utilisateur inconnu"}</BidiText> ·{" "}
                <time dateTime={entry.createdAt} title={formatDateTime(entry.createdAt)}>
                  {formatRelative(entry.createdAt)}
                </time>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
