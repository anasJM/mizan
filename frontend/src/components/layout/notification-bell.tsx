"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CalendarClock, CalendarDays, FileCheck2, FileWarning, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { BidiText } from "@/components/bidi-text";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import { firmDay, firmTime } from "@/lib/firm-time";
import { formatDay, formatRelative, relativeDay } from "@/lib/format";
import { CALENDAR_TYPE_LABELS } from "@/lib/labels";
import type { AppNotification, NotificationList, NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

const REFRESH_MS = 60_000;

const ICONS: Record<NotificationType, typeof Bell> = {
  EVENT_REMINDER: CalendarDays,
  DEADLINE_REMINDER: CalendarClock,
  DOCUMENT_READY: FileCheck2,
  DOCUMENT_FAILED: FileWarning,
};

/**
 * The bell of the top bar: how many notifications are unread, and the latest ones. Refreshed every
 * minute, when it's opened, and when the browser tab is shown again; paused while it's hidden.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<NotificationList | null>(null);
  /** Only shown while there is no list: a failed refresh keeps the last one. */
  const [error, setError] = useState<string | null>(null);
  // Goes up when something is marked as read: an answer asked for before that is out of date.
  const version = useRef(0);

  const refresh = useCallback((signal?: AbortSignal) => {
    const asked = version.current;
    api<NotificationList>("/notifications", { signal })
      .then((latest) => {
        if (signal?.aborted || asked !== version.current) return;
        setList(latest);
        setError(null);
      })
      .catch((failure: unknown) => {
        if (signal?.aborted) return;
        setError(failure instanceof ApiError ? failure.message : "Une erreur est survenue.");
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const refreshIfVisible = () => {
      if (!document.hidden) refresh(controller.signal);
    };
    refreshIfVisible();
    const timer = setInterval(refreshIfVisible, REFRESH_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh]);

  const unread = list?.unreadCount ?? 0;

  /** Shown as read at once; if the server didn't save it, the next refresh shows it unread again. */
  function markRead(item: AppNotification) {
    if (item.read) return;
    version.current += 1;
    setList(
      (current) =>
        current && {
          items: current.items.map((other) => (other.id === item.id ? { ...other, read: true } : other)),
          unreadCount: Math.max(0, current.unreadCount - 1),
        },
    );
    api<void>(`/notifications/${item.id}/read`, { method: "PATCH" }).catch(() => undefined);
  }

  async function markAllRead() {
    const newest = list?.items[0];
    if (!newest) return;
    version.current += 1;
    try {
      await api<void>("/notifications/read", { method: "PATCH", body: { until: newest.createdAt } });
      version.current += 1; // a refresh may have started while it was being saved
      refresh();
    } catch (failure) {
      toast.error(failure instanceof ApiError ? failure.message : "Une erreur est survenue.");
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) refresh();
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={unread > 0 ? `Notifications, ${unread} non lue${unread > 1 ? "s" : ""}` : "Notifications"}
        >
          <Bell aria-hidden="true" />
          {unread > 0 && (
            // Beside the bell's top right corner, not over it.
            <span
              className="absolute -top-1 left-1/2 ml-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-foreground tabular-nums"
              aria-hidden="true"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] gap-0 p-0" aria-label="Notifications">
        <div className="flex h-12 items-center justify-between gap-2 border-b px-4">
          <h2 className="font-medium">Notifications</h2>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={() => void markAllRead()}>
              Tout marquer comme lu
            </Button>
          )}
        </div>
        {list ? (
          list.items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <Bell className="size-8 text-muted-foreground" aria-hidden="true" />
              <p className="font-medium">Aucune notification</p>
              <p className="text-muted-foreground">
                Les rappels d&apos;audiences et d&apos;échéances s&apos;affichent ici.
              </p>
            </div>
          ) : (
            <ul className="max-h-[min(28rem,70vh)] divide-y overflow-y-auto">
              {list.items.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  onOpen={() => {
                    markRead(item);
                    setOpen(false);
                  }}
                />
              ))}
            </ul>
          )
        ) : error ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="font-medium">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setError(null);
                refresh();
              }}
            >
              <RefreshCw data-icon="inline-start" aria-hidden="true" />
              Réessayer
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 p-4" aria-busy="true" aria-label="Chargement des notifications">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Row({ item, onOpen }: { item: AppNotification; onOpen: () => void }) {
  const Icon = ICONS[item.type];
  const { headline, meta, href } = describe(item);
  return (
    <li>
      <Link
        href={href}
        onClick={onOpen}
        className={cn(
          "flex items-start gap-3 px-4 py-3 outline-none hover:bg-muted focus-visible:bg-muted",
          !item.read && "bg-accent/40",
        )}
      >
        <Icon
          className={cn(
            "mt-0.5 size-4 shrink-0",
            item.type === "DOCUMENT_FAILED" ? "text-destructive" : "text-primary",
          )}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1">
          <span className={cn("block", !item.read && "font-semibold")}>{headline}</span>
          <span className="block break-words">
            <BidiText>{item.details.title}</BidiText>
          </span>
          <span className="block text-xs text-muted-foreground">
            {[meta, item.case?.reference].filter(Boolean).join(" · ")}
          </span>
        </span>
        {!item.read && (
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary">
            <span className="sr-only">Non lue</span>
          </span>
        )}
      </Link>
    </li>
  );
}

/**
 * The French text and the page to open. Written now, not when it was sent: "Demain" becomes
 * "Aujourd'hui" the next day.
 */
function describe({ type, entityId, case: kase, details, createdAt }: AppNotification): {
  headline: string;
  meta: string;
  href: string;
} {
  const today = firmDay(new Date().toISOString());
  if (type === "EVENT_REMINDER" && details.start) {
    const label = CALENDAR_TYPE_LABELS[details.eventType ?? "REMINDER"];
    const day = firmDay(details.start);
    return {
      // An event that is over isn't "en retard".
      headline: day < today ? label : `${label} ${relativeDay(day, today).toLowerCase()}`,
      meta: `${formatDay(day)} à ${firmTime(details.start)}`,
      href: `/calendrier?date=${day}`,
    };
  }
  if (type === "DEADLINE_REMINDER" && details.dueDate) {
    return {
      headline: `Échéance ${relativeDay(details.dueDate, today).toLowerCase()}`,
      meta: formatDay(details.dueDate),
      href: kase ? `/dossiers/${kase.id}?tab=deadlines` : "/dossiers",
    };
  }
  return {
    headline: type === "DOCUMENT_FAILED" ? "L'analyse IA a échoué" : "Document analysé par l'IA",
    meta: formatRelative(createdAt),
    href: `/documents/${entityId}`,
  };
}
