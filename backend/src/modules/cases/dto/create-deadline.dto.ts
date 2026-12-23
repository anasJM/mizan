import { IsString, Length } from 'class-validator';
import { IsDay } from '../../../common/utils/is-day.js';
import { TrimToUndefined } from '../../../common/utils/transforms.js';
import { DEADLINE_TITLE_MAX, DEADLINE_TITLE_MIN } from './case-rules.js';

/** A new deadline. A day in the past is allowed (a deadline recorded late). */
export class CreateDeadlineDto {
  @TrimToUndefined()
  @IsString()
  @Length(DEADLINE_TITLE_MIN, DEADLINE_TITLE_MAX)
  title: string;

  @IsDay()
  dueDate: string;
}
