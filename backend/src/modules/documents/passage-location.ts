export type TextRange = { start: number; end: number };

/**
 * Where a passage of the search is in the document's text. `passages`: the texts of passages 0 to the
 * one wanted, in order. They are exact pieces of the text and overlap a little, so each one is looked
 * for after the start of the one before: a sentence repeated in the document (a header, a formula)
 * gives the right place. Null when the text doesn't have it.
 */
export function locatePassage(text: string, passages: string[]): TextRange | null {
  let range: TextRange | null = null;
  let from = 0;
  for (const passage of passages) {
    const start = passage ? text.indexOf(passage, from) : -1;
    range = start < 0 ? null : { start, end: start + passage.length };
    if (range) from = start + 1;
  }
  return range;
}
