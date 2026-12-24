"use client";

import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

// Same rules as the backend (backend/src/modules/documents/documents.types.ts).
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 40;

/** "  Urgent  Bail " → "urgent bail", as the backend stores it. */
export function normalizeTag(tag: string): string {
  return tag.trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");
}

type TagsInputProps = {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
};

/** Tags as chips: Enter or comma adds the typed tag, Backspace on an empty field removes the last. */
export function TagsInput({ id, value, onChange }: TagsInputProps) {
  const [draft, setDraft] = useState("");
  const full = value.length >= MAX_TAGS;

  function add(text: string) {
    const tag = normalizeTag(text).slice(0, MAX_TAG_LENGTH);
    if (tag && !value.includes(tag) && !full) onChange([...value, tag]);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault(); // Enter would submit the form
      add(draft);
    } else if (event.key === "Backspace" && draft === "" && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pointer-coarse:gap-y-4 pointer-coarse:py-2" aria-label="Tags">
          {value.map((tag) => (
            <li key={tag}>
              <Badge variant="secondary" className="gap-1 pr-1">
                <BidiText>{tag}</BidiText>
                <button
                  type="button"
                  className="touch-link rounded-sm p-0.5 hover:bg-muted-foreground/20"
                  onClick={() => onChange(value.filter((other) => other !== tag))}
                  aria-label={`Retirer le tag ${tag}`}
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        dir="auto"
        value={draft}
        maxLength={MAX_TAG_LENGTH}
        disabled={full}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => add(draft)}
        placeholder={full ? `${MAX_TAGS} tags maximum` : "Tapez un tag puis Entrée"}
      />
    </div>
  );
}
