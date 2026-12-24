import { Sparkles } from "lucide-react";
import { BidiText } from "@/components/bidi-text";

/** On a form pre-filled with a date the AI found: where it comes from, and that it must be checked. */
export function AiDateNotice({ documentTitle, timeMissing }: { documentTitle: string; timeMissing?: boolean }) {
  return (
    <p className="flex gap-2 rounded-lg border border-primary/20 bg-accent/40 px-3 py-2 text-sm">
      <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
      <span className="min-w-0 break-words">
        Date trouvée par l&apos;IA dans « <BidiText>{documentTitle}</BidiText> », à vérifier avant d&apos;ajouter.
        {timeMissing && " L'heure n'a pas été trouvée : indiquez-la."}
      </span>
    </p>
  );
}
