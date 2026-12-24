"use client";

import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { isValid, parseISO } from "date-fns";

export type FilterChanges = Record<string, string | null>;

/**
 * The filters of a list, kept in the URL (`?status=OPEN&type=CIVIL`): links from the dashboard, a
 * reload and the back button all give the same list. `null` removes a filter. With `inUrl: false`
 * (a list inside another page) they stay in memory and the URL is left alone.
 *
 * Anyone can type anything in a URL: read each value with `oneOf`, `idParam` or `dayParam`.
 */
export function useFilterParams(inUrl = true): [URLSearchParams, (changes: FilterChanges) => void] {
  const urlParams = useSearchParams();
  const [localParams, setLocalParams] = useState(() => new URLSearchParams());

  const change = useCallback(
    (changes: FilterChanges) => {
      if (!inUrl) {
        setLocalParams((current) => withChanges(current, changes));
        return;
      }
      const query = withChanges(new URLSearchParams(window.location.search), changes).toString();
      // Replaced, not pushed: "back" leaves the list instead of undoing the filters one by one.
      window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
    },
    [inUrl],
  );
  return [inUrl ? urlParams : localParams, change];
}

function withChanges(params: URLSearchParams, changes: FilterChanges): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) next.delete(name);
    else next.set(name, value);
  }
  return next;
}

/** The value when it is one of the allowed ones, else null (as if the filter wasn't there). */
export function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.find((candidate) => candidate === value) ?? null;
}

export function idParam(value: string | null): string | null {
  return value && /^[0-9a-f]{24}$/i.test(value) ? value : null;
}

/** A real day written `YYYY-MM-DD`. */
export function dayParam(value: string | null): string | null {
  return value && /^20\d{2}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)) ? value : null;
}
