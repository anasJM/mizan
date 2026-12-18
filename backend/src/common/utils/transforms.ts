import { Transform } from 'class-transformer';

type Normalize = (text: string) => string;

/**
 * For create DTOs: trims a string and turns an empty string into undefined,
 * so an empty form field counts as "not given".
 */
export function TrimToUndefined(normalize: Normalize = (text) => text): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = normalize(value.trim());
    return trimmed === '' ? undefined : trimmed;
  });
}

/**
 * For update DTOs: trims a string and turns an empty string into null,
 * so emptying a form field clears the stored value.
 */
export function TrimToNull(normalize: Normalize = (text) => text): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const trimmed = normalize(value.trim());
    return trimmed === '' ? null : trimmed;
  });
}

export const toUpper: Normalize = (text) => text.toUpperCase();
export const toLower: Normalize = (text) => text.toLowerCase();
