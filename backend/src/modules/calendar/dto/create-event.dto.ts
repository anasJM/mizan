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
import { TrimToUndefined } from '../../../common/utils/transforms.js';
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

const sent = (_dto: CreateEventDto, value: unknown): boolean => value !== undefined;

/** A new event. A past date is allowed (a hearing recorded afterwards). */
export class CreateEventDto {
  @TrimToUndefined()
  @IsString()
  @Length(TITLE_MIN, TITLE_MAX)
  title: string;

  @IsIn(EVENT_TYPES)
  type: EventType;

  @IsInstant()
  start: string;

  @ValidateIf(sent)
  @IsInstant()
  end?: string;

  @IsOptional()
  @TrimToUndefined()
  @IsString()
  @MaxLength(LOCATION_MAX)
  location?: string;

  // Left out = an event without a case. Not @IsOptional: that would let null through.
  @ValidateIf(sent)
  @IsMongoId()
  case?: string;

  // The document the date comes from: needs `case`, and must belong to it.
  @ValidateIf(sent)
  @IsMongoId()
  sourceDocument?: string;

  @ValidateIf(sent)
  @IsArray()
  @ArrayMaxSize(MAX_PARTICIPANTS)
  @ArrayUnique()
  @IsMongoId({ each: true })
  participants?: string[];

  @ValidateIf(sent)
  @IsInt()
  @Min(0)
  @Max(MAX_REMINDER_MINUTES)
  reminderMinutesBefore?: number;
}
