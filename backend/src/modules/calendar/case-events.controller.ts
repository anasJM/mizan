import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../users/users.types.js';
import { EventsService } from './events.service.js';
import type { EventView } from './events.types.js';

// Here and not in cases/: CalendarModule already imports CasesModule, so the other way round
// would be a circular import. The service answers 404 when the case isn't the user's.
@Controller('cases/:id/events')
export class CaseEventsController {
  constructor(private readonly eventsService: EventsService) {}

  /** Every event of the case, latest first (200 at most). Readable on an archived case too. */
  @Get()
  @Can.Anyone()
  list(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) caseId: string,
  ): Promise<EventView[]> {
    return this.eventsService.listForCase(actor, caseId);
  }
}
