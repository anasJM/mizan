import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { userTracker } from '../../common/utils/user-tracker.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { AssistantService } from './assistant.service.js';
import type { ChatResponse, ConversationListItem, ConversationView } from './assistant.types.js';
import { ChatDto } from './dto/chat.dto.js';
import { FeedbackDto } from './dto/feedback.dto.js';

// Every role: answers come only from the cases the user can access, and a conversation only
// exists for its author (404 for anyone else, admin included). The service checks both.
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistantService: AssistantService) {}

  /** Each question costs up to two embedding calls and one LLM call: 10 per minute per user. */
  @Post('chat')
  @Can.Anyone()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000, getTracker: userTracker } })
  @HttpCode(200)
  chat(@CurrentUser() actor: AuthUser, @Body() dto: ChatDto): Promise<ChatResponse> {
    return this.assistantService.chat(actor, dto);
  }

  @Get('conversations')
  @Can.Anyone()
  list(
    @CurrentUser() actor: AuthUser,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<ConversationListItem>> {
    return this.assistantService.list(actor, query);
  }

  @Get('conversations/:id')
  @Can.Anyone()
  findOne(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<ConversationView> {
    return this.assistantService.findOne(actor, id);
  }

  /** "Utile" / "Pas utile" under an answer. */
  @Patch('conversations/:id/exchanges/:exchangeId')
  @Can.Anyone()
  @HttpCode(204)
  setFeedback(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('exchangeId', ParseObjectIdPipe) exchangeId: string,
    @Body() dto: FeedbackDto,
  ): Promise<void> {
    return this.assistantService.setFeedback(actor, id, exchangeId, dto.feedback);
  }

  // A real delete: a conversation is personal, and nothing else depends on it.
  @Delete('conversations/:id')
  @Can.Anyone()
  @HttpCode(204)
  remove(@CurrentUser() actor: AuthUser, @Param('id', ParseObjectIdPipe) id: string): Promise<void> {
    return this.assistantService.remove(actor, id);
  }
}
