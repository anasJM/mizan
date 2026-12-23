/**
 * Repairs a tool call whose lists were sent as text. Nemotron Super sometimes writes a long list as
 * a string ("[{…}]"), often with an extra "}" at the end (seen on 23 Dec 2026 with the case
 * recommendations). Each such field is read as JSON; everything else is returned unchanged, and the
 * caller validates the result with its zod schema. Unit tests: tool-call-lists.spec.ts.
 */
export function parseListTexts(args: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => [key, parseListText(value)]),
  );
}

function parseListText(value: unknown): unknown {
  if (typeof value !== 'string' || !value.trimStart().startsWith('[')) return value;
  try {
    return JSON.parse(value.slice(value.indexOf('['), value.lastIndexOf(']') + 1));
  } catch {
    return value;
  }
}
