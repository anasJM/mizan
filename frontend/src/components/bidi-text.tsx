import { cn } from "@/lib/utils";

/**
 * Text written by a user or the AI, French or Arabic, inside the French interface. It is read in its
 * own direction and never reorders what is around it, but stays where a French value would be: at the
 * start of its line or cell.
 *
 * `truncate`: one line, "…" after the last words that fit (on the left for Arabic), and the whole
 * text in a tooltip. Needs a parent with a width: a cell of a fixed table, a `min-w-0` flex child.
 *
 * For whole paragraphs (description, summary, chat), use `dir="auto"` on the paragraph instead: an
 * Arabic paragraph is read from the right edge.
 */
export function BidiText({
  children,
  truncate = false,
  className,
}: {
  children: string;
  truncate?: boolean;
  className?: string;
}) {
  if (!truncate) return <bdi className={className}>{children}</bdi>;
  return (
    <span dir="auto" title={children} className={cn("block min-w-0 truncate text-left", className)}>
      {children}
    </span>
  );
}

/** Mostly Arabic: the paragraph gets the brand's line height for Arabic (`ar-text`). */
export function isArabic(text: string): boolean {
  const arabic = text.match(/[\u0600-\u06ff]/g)?.length ?? 0;
  const latin = text.match(/[a-zà-ÿ]/gi)?.length ?? 0;
  return arabic > latin;
}

/** "مذكرة.docx": the extension stays after the name, and stays visible when the name is cut. */
export function FileName({
  name,
  truncate = false,
  className,
}: {
  name: string;
  truncate?: boolean;
  className?: string;
}) {
  const extension = /\.[a-z0-9]{1,5}$/i.exec(name)?.[0] ?? "";
  const base = name.slice(0, name.length - extension.length);
  if (!truncate) {
    return (
      <span dir="ltr" className={cn("wrap-anywhere", className)}>
        <bdi>{base}</bdi>
        <bdi>{extension}</bdi>
      </span>
    );
  }
  return (
    <span dir="ltr" title={isolate(base) + extension} className={cn("flex max-w-full min-w-0", className)}>
      <span dir="auto" className="min-w-0 truncate text-left">
        {base}
      </span>
      <span className="shrink-0">{extension}</span>
    </span>
  );
}

/** "DOS-2026-0008 · Titre". With `truncate`, only the title is cut. */
export function CaseName({
  kase,
  truncate = false,
}: {
  kase: { reference: string; title: string };
  truncate?: boolean;
}) {
  if (!truncate) {
    return (
      <>
        <span className="whitespace-nowrap">{kase.reference}</span> · <BidiText>{kase.title}</BidiText>
      </>
    );
  }
  return (
    <span className="flex min-w-0">
      <span className="shrink-0 whitespace-pre">{kase.reference} · </span>
      <BidiText truncate>{kase.title}</BidiText>
    </span>
  );
}

/**
 * The same isolation where no tag is possible (tooltip, toast, a joined string): invisible Unicode
 * marks around the value ("first strong isolate" … "pop directional isolate").
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}
