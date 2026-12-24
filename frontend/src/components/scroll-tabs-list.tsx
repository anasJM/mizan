"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { TabsList } from "@/components/ui/tabs";

/**
 * A tab bar that may be wider than a phone: it scrolls sideways, the side where tabs are hidden
 * fades out, and the open tab is brought into view.
 */
export function ScrollTabsList({ active, children }: { active: string; children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);

  // On the element, not in a state: it changes at every scroll step.
  useEffect(() => {
    const element = list.current;
    if (!element) return;
    const update = () => {
      const hidden = element.scrollWidth - element.clientWidth;
      element.toggleAttribute("data-more-start", element.scrollLeft > 1);
      element.toggleAttribute("data-more-end", element.scrollLeft < hidden - 1);
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    // The bar itself, and the tabs: a count that arrives makes one wider, and pushes the open tab away.
    const observer = new ResizeObserver(() => {
      showActiveTab(element);
      update();
    });
    observer.observe(element);
    for (const tab of element.children) observer.observe(tab);
    return () => {
      element.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (list.current) showActiveTab(list.current);
  }, [active]);

  return (
    <TabsList
      ref={list}
      className="max-w-full justify-start overflow-x-auto overflow-y-hidden mask-r-from-100% mask-l-from-100% [scrollbar-width:none] data-more-end:mask-r-from-80% data-more-start:mask-l-from-80%"
    >
      {children}
    </TabsList>
  );
}

/** The open tab, with a bit of the one before it. */
function showActiveTab(list: HTMLElement) {
  const tab = list.querySelector<HTMLElement>("[data-state=active]");
  if (tab) list.scrollLeft += tab.getBoundingClientRect().left - list.getBoundingClientRect().left - 48;
}

/** "Documents ②": how many, after the tab's name. `label` replaces the number for screen readers. */
export function TabCount({ count, label, urgent = false }: { count: number; label?: string; urgent?: boolean }) {
  return (
    <span
      className={
        urgent
          ? "rounded-full bg-destructive px-1.5 text-xs font-medium text-white tabular-nums"
          : "rounded-full bg-foreground/10 px-1.5 text-xs font-medium tabular-nums"
      }
    >
      <span aria-hidden={label ? true : undefined}>{count}</span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}
