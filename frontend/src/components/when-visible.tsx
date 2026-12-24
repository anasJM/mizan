"use client";

import { startTransition, useEffect, useRef, useState, type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Draws its children the first time they come near the screen; until then, a grey block of the same
 * height. For what is slow to draw: five charts at once froze the dashboard for half a second.
 */
export function WhenVisible({ height, children }: { height: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible || !box.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        // A transition: a click or a key press goes first.
        if (entries.some(({ isIntersecting }) => isIntersecting)) startTransition(() => setVisible(true));
      },
      { rootMargin: "300px" },
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [visible]);

  if (visible) return children;
  return (
    <div ref={box}>
      <Skeleton className="w-full" style={{ height }} />
    </div>
  );
}
