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
