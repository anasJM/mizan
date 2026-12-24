"use client";

import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { BidiText, CaseName } from "@/components/bidi-text";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { CaseListItem, Paginated } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PickedCase = { id: string; reference: string; title: string };

type CasePickerProps = {
  id?: string;
  value: PickedCase | null;
  onChange: (kase: PickedCase) => void;
  invalid?: boolean;
  /** Archived cases can be picked too (a search filter: reading them is fine). */
  allowArchived?: boolean;
  /** Button text when nothing is picked. */
  placeholder?: string;
};

type SearchState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; cases: CaseListItem[] };

/**
 * Searchable list of the cases the user can see (the server searches, 10 at a time).
 * Archived cases are shown but can't be picked (they are read-only), unless `allowArchived`.
 */
export function CasePicker({
  id,
  value,
  onChange,
  invalid,
  allowArchived = false,
  placeholder = "Choisir un dossier",
}: CasePickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "loading" });

  // Search 300 ms after the last keystroke, while the list is open.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: "10", status: "ALL" });
      if (search.trim()) params.set("q", search.trim());
      setState({ kind: "loading" });
      api<Paginated<CaseListItem>>(`/cases?${params}`, { signal: controller.signal })
        .then((result) => setState({ kind: "ready", cases: result.data }))
        .catch(() => {
          if (!controller.signal.aborted) setState({ kind: "error" });
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, search]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid}
          className="w-full justify-between font-normal"
        >
          <span className={cn("min-w-0", !value && "truncate text-muted-foreground")}>
            {value ? <CaseName truncate kase={value} /> : placeholder}
          </span>
          <ChevronsUpDown className="opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
        {/* shouldFilter off: the server already filtered by the search words. */}
        <Command shouldFilter={false}>
          <CommandInput
            dir="auto"
            value={search}
            onValueChange={setSearch}
            placeholder="Référence, intitulé…"
          />
          <CommandList>
            {state.kind === "loading" && (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Recherche…
              </div>
            )}
            {state.kind === "error" && (
              <p className="py-6 text-center text-sm text-muted-foreground">Impossible de charger les dossiers.</p>
            )}
            {state.kind === "ready" && (
              <>
                <CommandEmpty>Aucun dossier trouvé.</CommandEmpty>
                <CommandGroup>
                  {state.cases.map((kase) => {
                    const archived = kase.status === "ARCHIVED";
                    return (
                      <CommandItem
                        key={kase.id}
                        value={kase.id}
                        disabled={archived && !allowArchived}
                        onSelect={() => {
                          onChange({ id: kase.id, reference: kase.reference, title: kase.title });
                          setOpen(false);
                        }}
                      >
                        <div className="min-w-0">
                          <CaseName truncate kase={kase} />
                          <div className="flex text-xs text-muted-foreground">
                            {archived && (
                              <span className="shrink-0 whitespace-pre">
                                {allowArchived ? "Archivé · " : "Archivé : lecture seule"}
                              </span>
                            )}
                            {(!archived || allowArchived) && (
                              <BidiText truncate>{kase.client?.displayName ?? "—"}</BidiText>
                            )}
                          </div>
                        </div>
                        <Check
                          className={cn("ml-auto", value?.id === kase.id ? "opacity-100" : "opacity-0")}
                          aria-hidden="true"
                        />
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
