import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { CasePolicy } from './cases.policy.js';
import { CasesService } from './cases.service.js';
import type { CaseListItem, CaseView } from './cases.types.js';
import { ChangeStatusDto } from './dto/change-status.dto.js';
import { CreateCaseDto } from './dto/create-case.dto.js';
import { ListCasesQueryDto } from './dto/list-cases-query.dto.js';
import { UpdateCaseDto } from './dto/update-case.dto.js';

// Reading: any signed-in user (@Can.Anyone); CasesService only returns the cases they can see.
// Changing a case: CasePolicy, checked per case in the service.
@Controller('cases')
export class CasesController {
  constructor(private readonly casesService: CasesService) {}

  @Get()
  @Can.Anyone()
  list(
    @CurrentUser() actor: AuthUser,
    @Query() query: ListCasesQueryDto,
  ): Promise<Paginated<CaseListItem>> {
    return this.casesService.list(actor, query);
  }

  @Get(':id')
  @Can.Anyone()
  findOne(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<CaseView> {
    return this.casesService.findOne(actor, id);
  }

  @Post()
  @Can(CasePolicy, 'create')
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateCaseDto): Promise<CaseView> {
    return this.casesService.create(actor, dto);
  }

  // The routes below: any signed-in user reaches the service, which answers 404 when the
  // case isn't theirs, then checks CasePolicy (edit / changeStatus) on that case: 403.
  @Patch(':id')
  @Can.Anyone()
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateCaseDto,
  ): Promise<CaseView> {
    return this.casesService.update(actor, id, dto);
  }

  @Patch(':id/status')
  @Can.Anyone()
  changeStatus(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ChangeStatusDto,
  ): Promise<CaseView> {
    return this.casesService.changeStatus(actor, id, dto.status);
  }

  // No DELETE: cases are archived, never removed.
  @Patch(':id/archive')
  @Can.Anyone()
  archive(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<CaseView> {
    return this.casesService.archive(actor, id);
  }

  @Patch(':id/unarchive')
  @Can.Anyone()
  unarchive(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<CaseView> {
    return this.casesService.unarchive(actor, id);
  }
}
