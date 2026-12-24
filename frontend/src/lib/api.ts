import { checkServer, SLOW_REQUEST_MS } from "@/lib/server-status";

/**
 * The one client for the backend. Calls go to /api/* on the same origin;
 * the Next.js rewrite forwards them to NestJS, and the browser sends the
 * httpOnly auth cookie automatically.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  /** Sent as JSON, except FormData (file uploads), which the browser encodes itself. */
  body?: unknown;
  signal?: AbortSignal;
};

const SERVER_UNAVAILABLE = "Serveur indisponible. Réessayez dans un instant.";

const FALLBACK_MESSAGES: Record<number, string> = {
  400: "Certaines informations sont invalides.",
  401: "Votre session a expiré. Veuillez vous reconnecter.",
  403: "Vous n'avez pas accès à cette ressource.",
  404: "Élément introuvable.",
  409: "Cet élément existe déjà.",
  413: "Fichier trop volumineux (10 Mo maximum).",
  429: "Trop de tentatives. Réessayez dans une minute.",
  // The Next.js /api proxy answers 500 when the backend is down; Render returns
  // 502/503 while the free instance wakes up.
  500: SERVER_UNAVAILABLE,
  502: SERVER_UNAVAILABLE,
  503: SERVER_UNAVAILABLE,
  // Vercel's /api rewrite gave up waiting (120 s).
  504: SERVER_UNAVAILABLE,
};

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = options;

  // FormData sets its own multipart Content-Type (with the boundary): no header from us.
  const isForm = body instanceof FormData;
  let res: Response;
  // Slow: an AI answer, or a server waking up? /health tells, and <ServerStatusNotice /> says so.
  const slow = setTimeout(() => void checkServer({ waitedMs: SLOW_REQUEST_MS }), SLOW_REQUEST_MS);
  try {
    res = await fetch(`/api${path}`, {
      method,
      signal,
      cache: "no-store",
      headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "Impossible de joindre le serveur. Vérifiez votre connexion.");
  } finally {
    clearTimeout(slow);
  }

  if (res.status === 401 && path !== "/auth/login") {
    await redirectToLogin();
  }

  if (!res.ok) {
    if (res.status >= 500) void checkServer();
    // Our backend writes French messages for these; others get a French fallback.
    // 503: the backend's own "IA indisponible" messages; Render's 503 while it wakes up isn't a
    // NestJS error body, so it still gets "Serveur indisponible" (see readErrorMessage).
    const useBackendMessage =
      [400, 404, 409, 503].includes(res.status) || (res.status === 401 && path === "/auth/login");
    throw new ApiError(res.status, await readErrorMessage(res, useBackendMessage));
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Session gone (expired, user deactivated): clear the cookie, then go to /login. */
async function redirectToLogin(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  const next = window.location.pathname + window.location.search;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload drops the previous user's client state
  window.location.assign(`/login?session=expired&next=${encodeURIComponent(next)}`);
}

/**
 * NestJS errors look like { statusCode, message }. Our own messages are French
 * strings; validation errors are arrays of English messages, so those get a
 * French fallback instead. A body without the matching statusCode didn't come
 * from NestJS (a proxy or Render's own error page): fallback too.
 */
async function readErrorMessage(res: Response, useBackendMessage: boolean): Promise<string> {
  const fallback = FALLBACK_MESSAGES[res.status] ?? "Une erreur est survenue. Veuillez réessayer.";
  if (!useBackendMessage) return fallback;
  try {
    const body: unknown = await res.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string" &&
      "statusCode" in body &&
      body.statusCode === res.status
    ) {
      return body.message;
    }
  } catch {
    // Not JSON: use the fallback.
  }
  return fallback;
}
