import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';

/** `YYYY-MM-DD` with a year from 2000 to 2099 (catches typos such as 0226). */
const DAY_PATTERN = /^20\d{2}-\d{2}-\d{2}$/;
const DAY_MESSAGE = 'La date doit être un jour valide au format AAAA-MM-JJ';

/** A calendar day: date only, no time, and a real one (no 2026-02-30). */
export function IsDay(): PropertyDecorator {
  return applyDecorators(
    Matches(DAY_PATTERN, { message: DAY_MESSAGE }),
    IsISO8601({ strict: true }, { message: DAY_MESSAGE }),
  );
}
