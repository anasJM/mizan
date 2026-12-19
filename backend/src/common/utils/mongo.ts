/** True for MongoDB's duplicate key error (a unique index was violated). */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

/** The field that caused a duplicate key error (from its keyPattern), if known. */
export function duplicateKeyField(error: unknown): string | undefined {
  if (
    isDuplicateKeyError(error) &&
    typeof error === 'object' &&
    error !== null &&
    'keyPattern' in error &&
    typeof error.keyPattern === 'object' &&
    error.keyPattern !== null
  ) {
    return Object.keys(error.keyPattern)[0];
  }
  return undefined;
}

/** Escapes user input before putting it in a RegExp. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Letters that people often type without their accent (French) or hamza (Arabic).
const LETTER_VARIANTS = [
  'aàâäAÀÂÄ',
  'cçCÇ',
  'eéèêëEÉÈÊË',
  'iîïIÎÏ',
  'oôöOÔÖ',
  'uùûüUÙÛÜ',
  'yÿYŸ',
  'اأإآ', // alef with or without hamza / madda
  'يى', // ya / alef maqsura
  'هة', // ha / ta marbuta (word endings)
];
const VARIANTS_OF = new Map<string, string>();
for (const group of LETTER_VARIANTS) for (const letter of group) VARIANTS_OF.set(letter, group);

/**
 * A regex source that finds `word` anywhere, whatever the accents: "echeance" finds
 * "Échéance", "اكتوبر" finds "أكتوبر". User input is escaped. Use with the `i` option.
 */
export function looseWordPattern(word: string): string {
  // By code point on purpose: the regex matches code points too (a combining mark is its own char).
  return Array.from(word)
    .map((char) => {
      const group = VARIANTS_OF.get(char);
      return group ? `[${group}]` : escapeRegex(char);
    })
    .join('');
}
