import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { CasePolicy } from './cases.policy.js';
import { CasesService } from './cases.service.js';
import type { CaseListItem, CaseView } from './cases.types.js';
import { CreateCaseDto } from './dto/create-case.dto.js';
import { ListCasesQueryDto } from './dto/list-cases-query.dto.js';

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
}
