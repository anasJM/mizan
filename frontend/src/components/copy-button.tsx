"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const DONE_MS = 2_000;

/** Copies a text to the clipboard and says so on the button itself. */
export function CopyButton({
  text,
  label,
  children,
}: {
  text: string;
  /** What is copied, for screen readers and the tooltip: "Copier le résumé". */
  label: string;
  /** Next to the icon; the icon alone without it. */
  children?: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), DONE_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Refused by the browser, or a page that isn't in HTTPS.
      toast.error("Copie impossible : sélectionnez le texte puis Ctrl + C.");
    }
  }

  const Icon = copied ? Check : Copy;
  return (
    <Button
      type="button"
      variant="ghost"
      size={children ? "sm" : "icon-sm"}
      className="text-muted-foreground"
      title={label}
      aria-label={copied ? "Copié" : label}
      onClick={() => void copy()}
    >
      <Icon data-icon={children ? "inline-start" : undefined} className={copied ? "text-primary" : undefined} aria-hidden="true" />
      {children && (copied ? "Copié" : children)}
      <span className="sr-only" role="status">
        {copied ? "Copié" : ""}
      </span>
    </Button>
  );
}
