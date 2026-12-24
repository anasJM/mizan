import { describe, expect, it } from 'vitest';
import { phonePattern } from './phone.js';

const finds = (typed: string, stored: string) => {
  const pattern = phonePattern(typed);
  return pattern !== null && new RegExp(pattern).test(stored);
};

describe('phonePattern', () => {
  it.each(['0612345678', '06 12 34 56 78', '+212 6 12 34 56 78', '00212612345678', '+212 (0)6 12 34 56 78', '06 12 34'])(
    'finds a number however it was typed: %s',
    (typed) => {
      expect(finds(typed, '+212 6 12 34 56 78')).toBe(true);
      expect(finds(typed, '0612345678')).toBe(true);
      expect(finds(typed, '06.12.34.56.78')).toBe(true);
    },
  );

  it('does not find another number', () => {
    expect(finds('0612345679', '+212 6 12 34 56 78')).toBe(false);
  });

  it('keeps foreign numbers and the middle of a number', () => {
    expect(finds('+33 1 23 45 67 89', '+33123456789')).toBe(true);
    expect(finds('3456', '+212 6 12 34 56 78')).toBe(true);
  });

  it.each(['', '06', '+', 'Benali', 'BE123456', '06 Benali'])('ignores what is not a phone number: "%s"', (typed) => {
    expect(phonePattern(typed)).toBeNull();
  });
});
