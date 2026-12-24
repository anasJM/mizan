const PHONE_QUERY = /^\+?[\d\s().-]+$/;
/** Without the ways of writing Morocco's prefix: "06…", "+212 6…", "00212 6…", "+212 (0)6…". */
const PREFIX = /^(?:(?:00)?2120?|0)(?=[5-8])/;
const MIN_DIGITS = 3;

/**
 * A regex that finds a phone number however it is spaced and prefixed, or null when the text isn't
 * one (or is too short to mean anything). Only digits come from the user: nothing to escape.
 */
export function phonePattern(text: string): string | null {
  if (!PHONE_QUERY.test(text.trim())) return null;
  const digits = text.replace(/\D/g, '').replace(PREFIX, '');
  return digits.length < MIN_DIGITS ? null : digits.split('').join('[\\s().-]*');
}
