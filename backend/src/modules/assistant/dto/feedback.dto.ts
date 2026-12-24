import { IsIn, ValidateIf } from 'class-validator';
import { FEEDBACKS, type Feedback } from '../assistant.types.js';

/** `PATCH /assistant/conversations/:id/exchanges/:exchangeId`. `null` takes the feedback back. */
export class FeedbackDto {
  @ValidateIf((dto: FeedbackDto) => dto.feedback !== null)
  @IsIn(FEEDBACKS)
  feedback: Feedback | null;
}
