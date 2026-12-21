import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { userTracker } from '../../common/utils/user-tracker.js';
import type { AuthUser } from '../users/users.types.js';
import { SemanticSearchDto } from './dto/semantic-search.dto.js';
import { SearchService } from './search.service.js';
import type { SemanticSearchResponse } from './search.types.js';

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /**
   * Every signed-in user: results come only from the cases they can access (the service filters).
   * Each search costs one embedding call on the free NVIDIA quota: 20 per minute per user (keyed
   * on the user id, since the IP changes behind the Vercel rewrite). 200: a search creates nothing.
   */
  @Post('semantic')
  @Can.Anyone()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000, getTracker: userTracker } })
  @HttpCode(200)
  semantic(
    @CurrentUser() actor: AuthUser,
    @Body() dto: SemanticSearchDto,
  ): Promise<SemanticSearchResponse> {
    return this.searchService.semantic(actor, dto);
  }
}
