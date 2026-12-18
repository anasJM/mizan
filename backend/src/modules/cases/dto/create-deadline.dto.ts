import { IsISO8601, IsString, Length, Matches } from 'class-validator';
import { TrimToUndefined } from '../../../common/utils/transforms.js';
import { DEADLINE_TITLE_MAX, DEADLINE_TITLE_MIN } from './case-rules.js';

/** `YYYY-MM-DD` with a year from 2000 to 2099 (catches typos such as 0226). */
export const DAY_PATTERN = /^20\d{2}-\d{2}-\d{2}$/;
export const DAY_MESSAGE = 'La date doit être un jour valide au format AAAA-MM-JJ';

/** A new deadline. A day in the past is allowed (a deadline recorded late). */
export class CreateDeadlineDto {
  @TrimToUndefined()
  @IsString()
  @Length(DEADLINE_TITLE_MIN, DEADLINE_TITLE_MAX)
  title: string;

  // Matches: date only, no time. IsISO8601 strict: a real day (no 2026-02-30).
  @Matches(DAY_PATTERN, { message: DAY_MESSAGE })
  @IsISO8601({ strict: true }, { message: DAY_MESSAGE })
  dueDate: string;
}
