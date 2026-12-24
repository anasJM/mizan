"use client";

import { useEffect, useState } from "react";
import { oneOf, useFilterParams, type FilterChanges } from "@/lib/use-filter-params";

/** The API's limit for `?q=`. */
export const MAX_SEARCH_LENGTH = 100;
const SEARCH_DELAY_MS = 300;

/**
 * Everything that decides which rows a list shows: filters, search words (`?q=`), order (`?sort=`)
 * and page (`?page=`). All in the URL, so a reload, the back button and a copied link give the same
 * rows; in memory with `inUrl: false` (see `useFilterParams`).
 *
 * `sorts`: the columns the API can sort on. `-title` is `title` the other way round.
 */
export function useListParams<Field extends string>({
  inUrl = true,
  sorts = [],
}: { inUrl?: boolean; sorts?: readonly Field[] } = {}) {
  const [params, change] = useFilterParams(inUrl);
  const query = (params.get("q") ?? "").trim().slice(0, MAX_SEARCH_LENGTH);
  const [search, setSearch] = useState(query);

  // The words come from the field (sent 300 ms after the last keystroke) or from a link or the back
  // button. Only those replace what is in the field: the user may already be typing the next word.
  const [known, setKnown] = useState({ query, sent: query });
  if (query !== known.query) {
    setKnown({ query, sent: query });
    if (query !== known.sent) setSearch(query);
  }
  useEffect(() => {
    const words = search.trim();
    if (words === known.sent) return;
    const timer = setTimeout(() => {
      setKnown((current) => ({ ...current, sent: words }));
      change({ q: words || null, page: null });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, known.sent, change]);

  const page = /^[1-9]\d{0,4}$/.test(params.get("page") ?? "") ? Number(params.get("page")) : 1;

  return {
    filters: params,
    /** Other filters or another order start again at page 1. */
    setFilters: (changes: FilterChanges) => change({ ...changes, page: null }),
    /** What is in the search field. */
    search,
    setSearch,
    /** What the rows are searched with. */
    query,
    page,
    setPage: (next: number) => {
      change({ page: next === 1 ? null : String(next) });
      if (inUrl) window.scrollTo({ top: 0 });
    },
    sort: oneOf(
      params.get("sort"),
      sorts.flatMap((field): Sort<Field>[] => [field, `-${field}`]),
    ),
    setSort: (sort: Sort<Field> | null) => change({ sort, page: null }),
  };
}

export type Sort<Field extends string = string> = Field | `-${Field}`;
