"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";

type CurrentUserContextValue = {
  user: User;
  logout: () => Promise<void>;
};

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

type State = { kind: "loading" } | { kind: "ready"; user: User } | { kind: "error"; message: string };

/**
 * Loads the signed-in user once (GET /auth/me) for the whole app shell.
 * A 401 is handled by lib/api (redirect to /login).
 */
export function CurrentUserProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const user = await api<User>("/auth/me");
      setState({ kind: "ready", user });
    } catch (error) {
      const message =
        error instanceof ApiError ? error.message : "Une erreur est survenue.";
      setState({ kind: "error", message });
    }
  }, []);

  useEffect(() => {
    // Fetching once on mount is intended here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    // Full page load: clears every client state of the previous user.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload drops the previous user's client state
    window.location.assign("/login");
  }, []);

  if (state.kind === "loading") {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Chargement…
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm">
        <p className="text-muted-foreground">{state.message}</p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw data-icon="inline-start" aria-hidden="true" />
          Réessayer
        </Button>
      </div>
    );
  }

  return (
    <CurrentUserContext.Provider value={{ user: state.user, logout }}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser(): CurrentUserContextValue {
  const value = useContext(CurrentUserContext);
  if (!value) throw new Error("useCurrentUser must be used inside CurrentUserProvider");
  return value;
}
