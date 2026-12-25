import { FileText, FileType2 } from "lucide-react";
import type { DocumentFileType } from "@/lib/types";

/** PDF or Word, told apart by the drawing: the brand allows one color for icons. */
export function FileTypeIcon({ type }: { type: DocumentFileType }) {
  const Icon = type === "PDF" ? FileText : FileType2;
  return <Icon className="size-5 shrink-0 text-muted-foreground" aria-label={type} />;
}
