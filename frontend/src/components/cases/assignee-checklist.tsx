"use client";

import { BidiText } from "@/components/bidi-text";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";

export type AssigneeOption = {
  id: string;
  name: string;
  /** Shown after the name, e.g. "vous" or "inactif". */
  note?: string;
  /** Can't be unticked (e.g. a lawyer can't remove themselves). */
  locked?: boolean;
};

type AssigneeChecklistProps = {
  idPrefix: string;
  options: AssigneeOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  emptyText: string;
};

/** A list of people to tick; used for the case's lawyers and assistants. */
export function AssigneeChecklist({ idPrefix, options, selected, onChange, emptyText }: AssigneeChecklistProps) {
  if (options.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  }

  return (
    <div className="flex max-h-44 flex-col gap-2.5 overflow-y-auto rounded-lg border p-3">
      {options.map((option) => {
        const id = `${idPrefix}-${option.id}`;
        const checked = selected.includes(option.id);
        return (
          <Field key={option.id} orientation="horizontal">
            <Checkbox
              id={id}
              checked={checked}
              disabled={option.locked}
              onCheckedChange={(value) =>
                onChange(
                  value === true
                    ? [...selected, option.id]
                    : selected.filter((selectedId) => selectedId !== option.id),
                )
              }
            />
            <FieldLabel htmlFor={id} className="font-normal">
              <BidiText>{option.name}</BidiText>
              {option.note && <span className="text-muted-foreground"> ({option.note})</span>}
            </FieldLabel>
          </Field>
        );
      })}
    </div>
  );
}
