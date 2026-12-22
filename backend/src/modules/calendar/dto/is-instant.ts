import { applyDecorators } from '@nestjs/common';
import { IsISO8601, Matches } from 'class-validator';
import { INSTANT_MESSAGE, INSTANT_PATTERN } from '../event-times.js';

/** A date and time with its offset, on a day that exists (`strict`: no 30 February). */
export function IsInstant(): PropertyDecorator {
  return applyDecorators(
    Matches(INSTANT_PATTERN, { message: INSTANT_MESSAGE }),
    IsISO8601({ strict: true }, { message: INSTANT_MESSAGE }),
  );
}
