import { HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import type { AiError } from './ai.service.js';

const AI_BUSY = 'Le service d’IA est saturé. Réessayez dans quelques minutes.';

/** A failed AI call as an HTTP error in French: 429 when the free quota is hit, otherwise 503. */
export function toAiHttpException(error: AiError, unavailableMessage: string): HttpException {
  return error.reason === 'RATE_LIMIT'
    ? new HttpException(AI_BUSY, HttpStatus.TOO_MANY_REQUESTS)
    : new ServiceUnavailableException(unavailableMessage);
}
