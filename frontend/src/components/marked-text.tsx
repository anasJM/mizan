import { Fragment, type Ref } from "react";
import type { TextRange } from "@/lib/types";

/**
 * A plain text with some parts highlighted: the words of a search, a cited passage. `ranges` are in
 * reading order and don't overlap. `from` / `to`: show only that part of the text.
 */
export function MarkedText({
  text,
  ranges,
  from = 0,
  to = text.length,
  firstRef,
}: {
  text: string;
  ranges: TextRange[];
  from?: number;
  to?: number;
  /** The first highlighted part, to scroll to it. */
  firstRef?: Ref<HTMLElement>;
}) {
  const shown = ranges
    .map(({ start, end }) => ({ start: Math.max(start, from), end: Math.min(end, to) }))
    .filter(({ start, end }) => end > start);
  return (
    <>
      {shown.map(({ start, end }, index) => (
        <Fragment key={start}>
          {text.slice(index === 0 ? from : shown[index - 1].end, start)}
          <mark ref={index === 0 ? firstRef : undefined} className="rounded-sm bg-highlight text-foreground">
            {text.slice(start, end)}
          </mark>
        </Fragment>
      ))}
      {text.slice(shown.at(-1)?.end ?? from, to)}
    </>
  );
}
