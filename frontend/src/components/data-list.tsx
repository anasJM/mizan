"use client";

import { useEffect, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import { MAX_SEARCH_LENGTH, type Sort } from "@/lib/use-list-params";
import { cn } from "@/lib/utils";

/*
 * The parts around the table of a list (Clients, Dossiers, Documents, Utilisateurs), in this order:
 * <ListSearch> and the filters, <ListSummary>, the table with its <SortableHead> cells,
 * <ListPagination>. Their state is `useListParams`.
 */

export function ListSearch({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <div className="relative w-full sm:w-72">
      <Search
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        dir="auto"
        value={value}
        maxLength={MAX_SEARCH_LENGTH}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="pl-8"
      />
    </div>
  );
}

const DEFAULT = "DEFAULT";

/** How many rows match, and the order: the menu also reaches the columns a narrow screen hides. */
export function ListSummary<Field extends string>({
  total,
  noun,
  sort,
  onSort,
  sortOptions,
  defaultLabel,
}: {
  /** null while loading, undefined when the list failed to load. */
  total: number | null | undefined;
  noun: { one: string; many: string };
  sort?: Sort<Field> | null;
  onSort?: (sort: Sort<Field> | null) => void;
  sortOptions?: { value: Sort<Field>; label: string }[];
  /** The order without `?sort=`. */
  defaultLabel?: string;
}) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
      <p className="text-muted-foreground" role="status">
        {total === null && "Chargement…"}
        {typeof total === "number" && `${total.toLocaleString("fr-FR")} ${total > 1 ? noun.many : noun.one}`}
      </p>
      {onSort && sortOptions && (
        <Select
          value={sort ?? DEFAULT}
          onValueChange={(value) => onSort(sortOptions.find((option) => option.value === value)?.value ?? null)}
        >
          <SelectTrigger size="sm" aria-label="Trier la liste" className="max-w-full">
            <span className="text-muted-foreground">Tri :</span>
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value={DEFAULT}>{defaultLabel}</SelectItem>
            {sortOptions.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}

/** A column title that sorts: a first click, then the other way round, then the usual order again. */
export function SortableHead<Field extends string>({
  field,
  sort,
  onSort,
  defaultSort,
  className,
  children,
}: {
  field: Field;
  sort: Sort<Field> | null;
  onSort: (sort: Sort<Field> | null) => void;
  /** When the list's usual order is this column: `-createdAt`. */
  defaultSort?: Sort<Field>;
  className?: string;
  children: ReactNode;
}) {
  const current = sort ?? defaultSort ?? null;
  const direction = current === field ? "ascending" : current === `-${field}` ? "descending" : "none";
  const first: Sort<Field> = defaultSort ?? field;
  const second: Sort<Field> = first === field ? `-${field}` : field;
  const next = current === first ? second : current === second ? null : first;
  const Icon = direction === "ascending" ? ArrowUp : direction === "descending" ? ArrowDown : ChevronsUpDown;
  return (
    <TableHead className={className} aria-sort={direction}>
      <button
        type="button"
        onClick={() => onSort(next)}
        className="touch-link group/sort -mx-1 inline-flex max-w-full items-center gap-1 rounded-sm px-1 py-1 outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="truncate">{children}</span>
        <Icon
          className={cn(
            "size-3.5 shrink-0",
            direction === "none" ? "text-muted-foreground/60 group-hover/sort:text-primary" : "text-primary",
          )}
          aria-hidden="true"
        />
      </button>
    </TableHead>
  );
}

/** "Page 2 sur 7" and its buttons; nothing when everything fits on one page. */
export function ListPagination({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  // An old link, or rows archived since: that page no longer exists.
  const tooFar = page > last;
  useEffect(() => {
    if (tooFar) onPage(last);
  }, [tooFar, last, onPage]);

  if (last === 1) return null;
  return (
    <nav className="flex items-center justify-between text-sm text-muted-foreground" aria-label="Pages de la liste">
      <span>
        Page {page} sur {last}
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}>
          Précédent
        </Button>
        <Button variant="outline" size="sm" disabled={page >= last} onClick={() => onPage(page + 1)}>
          Suivant
        </Button>
      </div>
    </nav>
  );
}
