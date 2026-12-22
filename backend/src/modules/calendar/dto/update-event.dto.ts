import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { TrimToNull } from '../../../common/utils/transforms.js';
import {
  EVENT_TYPES,
  LOCATION_MAX,
  MAX_PARTICIPANTS,
  MAX_REMINDER_MINUTES,
  TITLE_MAX,
  TITLE_MIN,
  type EventType,
} from '../events.types.js';
import { IsInstant } from './is-instant.js';

const sent = (_dto: UpdateEventDto, value: unknown): boolean => value !== undefined;

/**
 * Only the fields sent change; `null` clears `end`, `location` and `reminderMinutesBefore`.
 * No `case` or `sourceDocument`: they can't change (the ValidationPipe refuses unknown fields).
 */
export class UpdateEventDto {
  @ValidateIf(sent)
  @TrimToNull()
  @IsString()
  @Length(TITLE_MIN, TITLE_MAX)
  title?: string;

  @ValidateIf(sent)
  @IsIn(EVENT_TYPES)
  type?: EventType;

  @ValidateIf(sent)
  @IsInstant()
  start?: string;

  @IsOptional()
  @IsInstant()
  end?: string | null;

  @IsOptional()
  @TrimToNull()
  @IsString()
  @MaxLength(LOCATION_MAX)
  location?: string | null;

  @ValidateIf(sent)
  @IsArray()
  @ArrayMaxSize(MAX_PARTICIPANTS)
  @ArrayUnique()
  @IsMongoId({ each: true })
  participants?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_REMINDER_MINUTES)
  reminderMinutesBefore?: number | null;
}
