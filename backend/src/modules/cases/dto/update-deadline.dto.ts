import { IsBoolean, IsString, Length, ValidateIf } from 'class-validator';
import { IsDay } from '../../../common/utils/is-day.js';
import { TrimToNull } from '../../../common/utils/transforms.js';
import { DEADLINE_TITLE_MAX, DEADLINE_TITLE_MIN } from './case-rules.js';

const sent = (_dto: UpdateDeadlineDto, value: unknown): boolean => value !== undefined;

/**
 * Only the fields sent are changed. `done: true` marks it done (and records when),
 * `done: false` reopens it. Not @IsOptional: none of these may be null.
 */
export class UpdateDeadlineDto {
  @ValidateIf(sent)
  @TrimToNull()
  @IsString()
  @Length(DEADLINE_TITLE_MIN, DEADLINE_TITLE_MAX)
  title?: string;

  @ValidateIf(sent)
  @IsDay()
  dueDate?: string;

  @ValidateIf(sent)
  @IsBoolean()
  done?: boolean;
}
