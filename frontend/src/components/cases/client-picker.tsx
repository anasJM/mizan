"use client";

import { useEffect, useState } from "react";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { BidiText } from "@/components/bidi-text";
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
import type { Client, Paginated } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PickedClient = { id: string; displayName: string };

type ClientPickerProps = {
  id?: string;
  value: PickedClient | null;
  onChange: (client: PickedClient) => void;
  invalid?: boolean;
};

type SearchState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; clients: Client[] };

/** Searchable list of active clients (the server searches, 10 results at a time). */
export function ClientPicker({ id, value, onChange, invalid }: ClientPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [state, setState] = useState<SearchState>({ kind: "loading" });

  // Search 300 ms after the last keystroke, while the list is open.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ limit: "10", status: "ACTIVE" });
      if (search.trim()) params.set("q", search.trim());
      setState({ kind: "loading" });
      api<Paginated<Client>>(`/clients?${params}`, { signal: controller.signal })
        .then((result) => setState({ kind: "ready", clients: result.data }))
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
          <span className={cn("min-w-0", !value && "text-muted-foreground")}>
            {value ? <BidiText truncate>{value.displayName}</BidiText> : "Choisir un client"}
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
            placeholder="Nom, CIN, ICE, téléphone…"
          />
          <CommandList>
            {state.kind === "loading" && (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Recherche…
              </div>
            )}
            {state.kind === "error" && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Impossible de charger les clients.
              </p>
            )}
            {state.kind === "ready" && (
              <>
                <CommandEmpty>Aucun client actif trouvé.</CommandEmpty>
                <CommandGroup>
                  {state.clients.map((client) => (
                    <CommandItem
                      key={client.id}
                      value={client.id}
                      onSelect={() => {
                        onChange({ id: client.id, displayName: client.displayName });
                        setOpen(false);
                      }}
                    >
                      <BidiText truncate>{client.displayName}</BidiText>
                      {client.city && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          <BidiText>{client.city}</BidiText>
                        </span>
                      )}
                      <Check
                        className={cn("ml-auto", value?.id === client.id ? "opacity-100" : "opacity-0")}
                        aria-hidden="true"
                      />
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
