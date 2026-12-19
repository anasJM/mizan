import { Transform } from 'class-transformer';

/** "  Urgent  Bail " → "urgent bail": tags are compared and filtered as typed this way. */
export function normalizeTag(tag: string): string {
  return tag.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
}

/**
 * Tags arrive as one string (one multipart field, or a query) or as an array (JSON, repeated
 * multipart fields). Result: an array of normalized, non-empty, distinct tags. Anything that
 * isn't a string is left in place so the validators reject it.
 */
export function NormalizeTags(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null) return value;
    const list: unknown[] = Array.isArray(value) ? value : [value];
    const tags: unknown[] = [];
    for (const item of list) {
      if (typeof item !== 'string') {
        tags.push(item);
        continue;
      }
      const tag = normalizeTag(item);
      if (tag && !tags.includes(tag)) tags.push(tag);
    }
    return tags;
  });
}
