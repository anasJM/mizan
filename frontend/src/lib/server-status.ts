import { useSyncExternalStore } from "react";

/**
 * Is the backend awake? On Render's free plan it sleeps after 15 minutes without traffic and needs
 * about a minute to start. `checkServer` asks GET /health until it answers; <ServerStatusNotice />
 * tells the user what is happening meanwhile.
 */
export type ServerStatus = { kind: "ok" } | { kind: "starting"; since: number } | { kind: "down" };

/** A request still waiting after this long makes lib/api.ts check the server. */
export const SLOW_REQUEST_MS = 1_500;
/** No answer from /health for this long: say so. (Awake, it answers in under a second.) */
const NOTICE_AFTER_MS = 1_500;
const RETRY_MS = 3_000;
const ATTEMPT_TIMEOUT_MS = 30_000;
const GIVE_UP_MS = 180_000;

const OK: ServerStatus = { kind: "ok" };
let status: ServerStatus = OK;
const listeners = new Set<() => void>();
let running: Promise<void> | null = null;

function setStatus(next: ServerStatus) {
  status = next;
  listeners.forEach((listener) => listener());
}

async function isAwake(): Promise<boolean> {
  try {
    const res = await fetch("/api/health", {
      cache: "no-store",
      signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function waitUntilAwake(since: number, noticeAfterMs: number): Promise<void> {
  const notice = setTimeout(() => setStatus({ kind: "starting", since }), noticeAfterMs);
  try {
    while (Date.now() - since < GIVE_UP_MS) {
      if (await isAwake()) {
        setStatus(OK);
        return;
      }
      // No network on this computer: the request that failed already says so.
      if (!navigator.onLine) {
        setStatus(OK);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    setStatus({ kind: "down" });
  } finally {
    clearTimeout(notice);
  }
}

/** Checks the server, once at a time. `waitedMs`: how long the user has already been waiting. */
export function checkServer({ waitedMs = 0, noticeAfterMs = NOTICE_AFTER_MS } = {}): Promise<void> {
  running ??= waitUntilAwake(Date.now() - waitedMs, noticeAfterMs).finally(() => {
    running = null;
  });
  return running;
}

/** Resolves when no check is running any more: the server answered, or we gave up. */
export function serverReady(): Promise<void> {
  return running ?? Promise.resolve();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useServerStatus(): ServerStatus {
  return useSyncExternalStore(
    subscribe,
    () => status,
    () => OK,
  );
}
