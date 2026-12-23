import { Controller, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { userTracker } from '../../common/utils/user-tracker.js';
import type { AuthUser } from '../users/users.types.js';
import { RecommendationsService } from './recommendations.service.js';
import type { RecommendationsView } from './recommendations.types.js';

// Not in cases/: it needs the case's events, and CalendarModule already imports CasesModule.
// Everyone on the case, assistants included; the service answers 404 when it isn't the user's.
@Controller('cases/:id/recommendations')
export class RecommendationsController {
  constructor(private readonly recommendationsService: RecommendationsService) {}

  /** POST: each call costs one LLM call (nothing is stored). 5 per minute per user. */
  @Post()
  @Can.Anyone()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000, getTracker: userTracker } })
  @HttpCode(200)
  recommend(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) caseId: string,
  ): Promise<RecommendationsView> {
    return this.recommendationsService.recommend(actor, caseId);
  }
}
