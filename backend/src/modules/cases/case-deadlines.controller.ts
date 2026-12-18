import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../users/users.types.js';
import { CaseDeadlinesService } from './case-deadlines.service.js';
import type { CaseView } from './cases.types.js';
import { CreateDeadlineDto } from './dto/create-deadline.dto.js';
import { UpdateDeadlineDto } from './dto/update-deadline.dto.js';

// Any signed-in user reaches the service, which answers 404 when the case isn't theirs,
// then checks CasePolicy 'manageDeadlines' on that case (403). Every route returns the case.
@Controller('cases/:id/deadlines')
export class CaseDeadlinesController {
  constructor(private readonly deadlinesService: CaseDeadlinesService) {}

  @Post()
  @Can.Anyone()
  add(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) caseId: string,
    @Body() dto: CreateDeadlineDto,
  ): Promise<CaseView> {
    return this.deadlinesService.add(actor, caseId, dto);
  }

  @Patch(':deadlineId')
  @Can.Anyone()
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) caseId: string,
    @Param('deadlineId', ParseObjectIdPipe) deadlineId: string,
    @Body() dto: UpdateDeadlineDto,
  ): Promise<CaseView> {
    return this.deadlinesService.update(actor, caseId, deadlineId, dto);
  }

  // 200 with the updated case (not 204), like the other routes.
  @Delete(':deadlineId')
  @Can.Anyone()
  remove(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) caseId: string,
    @Param('deadlineId', ParseObjectIdPipe) deadlineId: string,
  ): Promise<CaseView> {
    return this.deadlinesService.remove(actor, caseId, deadlineId);
  }
}
