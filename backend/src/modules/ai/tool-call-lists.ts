/**
 * Repairs a tool call whose lists were sent as text. Nemotron Super sometimes opens a quote before
 * a list and closes it at the end of the answer (23 Dec 2026, about one answer in three on some
 * cases), so the first field holds everything that follows:
 *   {"a": "[1], \"b\": [2]}"}   instead of   {"a": [1], "b": [2]}
 * The text is read as the rest of the object, and the fields it swallowed are put back. Everything
 * else is returned unchanged; the caller validates the result with its zod schema.
 * Unit tests: tool-call-lists.spec.ts.
 */
export function parseListTexts(args: Record<string, unknown>): Record<string, unknown> {
  const repaired: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    const fields = typeof value === 'string' ? readAsFields(key, value) : null;
    Object.assign(repaired, fields ?? { [key]: value });
  }
  return repaired;
}

/** The object's fields from `key` on, when `text` starts with a list; null when it isn't JSON. */
function readAsFields(key: string, text: string): Record<string, unknown> | null {
  if (!text.trimStart().startsWith('[')) return null;
  const start = `{${JSON.stringify(key)}:${text}`;
  // With the object's closing brace inside the text, or without it.
  for (const json of [start, `${start}}`]) {
    try {
      return JSON.parse(json) as Record<string, unknown>;
    } catch {
      // Not this form.
    }
  }
  return null;
}
