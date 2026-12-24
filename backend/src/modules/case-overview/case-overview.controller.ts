import { Controller, Get, Param } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../users/users.types.js';
import { CaseOverviewService } from './case-overview.service.js';
import type { CaseOverview } from './case-overview.types.js';

// Not in cases/: it needs the case's events, and CalendarModule already imports CasesModule.
@Controller('cases/:id/overview')
export class CaseOverviewController {
  constructor(private readonly caseOverview: CaseOverviewService) {}

  /** Everyone on the case; the service answers 404 when it isn't the user's. */
  @Get()
  @Can.Anyone()
  read(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) caseId: string,
  ): Promise<CaseOverview> {
    return this.caseOverview.read(actor, caseId);
  }
}
