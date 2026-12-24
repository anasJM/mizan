"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Check, CircleAlert, FileText, FileUp, Loader2, X } from "lucide-react";
import { FileName } from "@/components/bidi-text";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { formatFileSize } from "@/lib/format";
import { cn } from "@/lib/utils";

// Same rules as the backend (backend/src/modules/documents/documents.types.ts).
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = /\.(pdf|docx)$/i;
/** At once: the AI reads one document at a time, about ten seconds each. */
export const MAX_FILES = 10;

export type UploadItem = {
  id: string;
  file: File;
  status: "ready" | "sending" | "sent" | "failed";
  /** Why the server refused it. */
  error?: string;
};

/** Adds the files that can be sent; `refused` says why the others can't. */
export function addFiles(items: UploadItem[], files: File[]): { items: UploadItem[]; refused: string[] } {
  const next = [...items];
  const refused: string[] = [];
  let tooMany = false;
  for (const file of files) {
    if (next.some((item) => isSameFile(item.file, file))) continue;
    if (!ACCEPTED.test(file.name)) refused.push(`${file.name} : fichiers PDF ou DOCX uniquement`);
    else if (file.size > MAX_BYTES) refused.push(`${file.name} : 10 Mo maximum`);
    else if (next.length >= MAX_FILES) tooMany = true;
    else next.push({ id: crypto.randomUUID(), file, status: "ready" });
  }
  if (tooMany) refused.push(`${MAX_FILES} fichiers maximum à la fois : les suivants n'ont pas été ajoutés`);
  return { items: next, refused };
}

function isSameFile(a: File, b: File): boolean {
  return a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
}

/**
 * The files to send: a button that is also a drop zone, then one line per file with its result.
 * While it is on screen, a file dropped anywhere is taken: beside the zone, the browser would open
 * the file in place of the page, and the form would be lost.
 */
export function UploadFiles({
  id,
  buttonRef,
  items,
  refused,
  missing,
  disabled,
  onAdd,
  onRemove,
}: {
  id: string;
  buttonRef: RefObject<HTMLButtonElement | null>;
  items: UploadItem[];
  refused: string[];
  /** Sent without a file. */
  missing: boolean;
  disabled: boolean;
  onAdd: (files: File[]) => void;
  onRemove: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const over = useFileDrop(onAdd, disabled);
  const errorId = `${id}-error`;
  const invalid = missing || refused.length > 0;

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = ""; // so the same file can be picked again after it was removed
          if (files.length > 0) onAdd(files);
        }}
      />
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        data-over={over}
        data-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        className={cn(
          "flex flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 text-center text-sm transition-colors outline-none",
          "hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
          "data-[invalid=true]:border-destructive data-[over=true]:border-primary data-[over=true]:bg-accent",
          items.length > 0 ? "py-3" : "py-6",
        )}
      >
        {items.length === 0 && <FileUp className="size-6 text-muted-foreground" aria-hidden="true" />}
        <span className="font-medium">
          {over ? "Déposez les fichiers" : items.length > 0 ? "Ajouter d'autres fichiers" : "Choisir des fichiers"}
        </span>
        <span className="text-xs text-muted-foreground">
          <span className="pointer-coarse:hidden">ou les déposer ici · </span>PDF ou DOCX, 10 Mo maximum par fichier
        </span>
      </button>
      <FieldError id={errorId}>
        {missing ? (
          "Choisissez un fichier"
        ) : refused.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {refused.map((reason) => (
              <li key={reason} className="wrap-anywhere">
                <bdi>{reason}</bdi>
              </li>
            ))}
          </ul>
        ) : null}
      </FieldError>

      {items.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border" aria-label="Fichiers à téléverser">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2.5 py-1.5 pr-1.5 pl-3 text-sm">
              <StatusIcon status={item.status} />
              <div className="min-w-0 flex-1">
                <FileName truncate name={item.file.name} className="font-medium" />
                <p className={cn("text-xs", item.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                  {item.status === "failed" ? item.error : `${formatFileSize(item.file.size)}${STATUS_TEXTS[item.status]}`}
                </p>
              </div>
              {item.status !== "sent" && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={disabled}
                  onClick={() => {
                    onRemove(item.id);
                    buttonRef.current?.focus(); // the button that had the focus is gone
                  }}
                  aria-label={`Retirer ${item.file.name}`}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

const STATUS_TEXTS = { ready: "", sending: " · Envoi…", sent: " · Ajouté" };

function StatusIcon({ status }: { status: UploadItem["status"] }) {
  if (status === "sending") return <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />;
  if (status === "sent") return <Check className="size-4 shrink-0 text-success" aria-hidden="true" />;
  if (status === "failed") return <CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden="true" />;
  return <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />;
}

/** Files dropped anywhere in the window. True while some are held over it. */
function useFileDrop(onDrop: (files: File[]) => void, disabled: boolean): boolean {
  const [over, setOver] = useState(false);
  const latest = useRef({ onDrop, disabled });
  useEffect(() => {
    latest.current = { onDrop, disabled };
  });

  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;
    function handleOver(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setOver(!latest.current.disabled);
    }
    function handleLeave(event: DragEvent) {
      if (!event.relatedTarget) setOver(false); // out of the window, not onto another element
    }
    function handleDrop(event: DragEvent) {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setOver(false);
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0 && !latest.current.disabled) latest.current.onDrop(files);
    }
    window.addEventListener("dragover", handleOver);
    window.addEventListener("dragleave", handleLeave);
    window.addEventListener("drop", handleDrop);
    return () => {
      window.removeEventListener("dragover", handleOver);
      window.removeEventListener("dragleave", handleLeave);
      window.removeEventListener("drop", handleDrop);
    };
  }, []);

  return over;
}
