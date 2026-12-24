"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Client, Paginated } from "@/lib/types";

const TYPING_DELAY_MS = 400;

/**
 * The other client who already has this CIN or ICE, looked up while typing; null when there is none
 * or when the number isn't complete. Only a warning: the API refuses a duplicate anyway, so a failed
 * lookup says nothing.
 */
export function useExistingClient(field: "cin" | "ice", value: string | null, exceptId?: string): Client | null {
  const query = value ? new URLSearchParams({ [field]: value, status: "ALL", limit: "1" }).toString() : null;
  const [found, setFound] = useState<{ query: string; client: Client | null } | null>(null);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<Paginated<Client>>(`/clients?${query}`, { signal: controller.signal })
        .then(({ data }) => setFound({ query, client: data[0] ?? null }))
        .catch(() => {});
    }, TYPING_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const client = query !== null && found?.query === query ? found.client : null;
  return client?.id === exceptId ? null : client;
}
