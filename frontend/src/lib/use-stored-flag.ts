import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
/** For browsers that refuse localStorage (private mode): kept until the page is reloaded. */
const memory = new Map<string, boolean>();

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return memory.get(key) ?? false;
  }
}

/** A yes/no display preference kept in this browser; false until it is set. Never for data. */
export function useStoredFlag(key: string): [boolean, (value: boolean) => void] {
  const value = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => read(key),
    () => false,
  );
  const set = useCallback(
    (next: boolean) => {
      memory.set(key, next);
      try {
        window.localStorage.setItem(key, next ? "1" : "0");
      } catch {
        // Kept in memory only.
      }
      listeners.forEach((listener) => listener());
    },
    [key],
  );
  return [value, set];
}
