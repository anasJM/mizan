import { IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { TrimToUndefined } from '../../../common/utils/transforms.js';
import { MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH } from '../assistant.types.js';

/** `POST /assistant/chat`. */
export class ChatDto {
  @TrimToUndefined()
  @IsString()
  @MinLength(MIN_QUESTION_LENGTH)
  @MaxLength(MAX_QUESTION_LENGTH)
  question: string;

  // Continue this conversation. Left out: a new one starts.
  @IsOptional()
  @IsMongoId()
  conversation?: string;

  // New conversation only: limit it to one case (404 when it isn't the user's).
  @IsOptional()
  @IsMongoId()
  case?: string;
}
