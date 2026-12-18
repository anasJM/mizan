import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { ActivityEntry } from '../activity/activity.types.js';
import type { AuthUser, Paginated } from '../users/users.types.js';
import { ClientPolicy } from './clients.policy.js';
import { ClientsService } from './clients.service.js';
import type { ClientView } from './clients.types.js';
import { CreateClientDto } from './dto/create-client.dto.js';
import { ListClientsQueryDto } from './dto/list-clients-query.dto.js';
import { UpdateClientDto } from './dto/update-client.dto.js';

// Every route: signed in + ClientPolicy.manage (all roles: clients are shared).
@Can(ClientPolicy, 'manage')
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Get()
  list(@Query() query: ListClientsQueryDto): Promise<Paginated<ClientView>> {
    return this.clientsService.list(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string): Promise<ClientView> {
    return this.clientsService.findById(id);
  }

  @Get(':id/history')
  history(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Query() query: PaginationQueryDto,
  ): Promise<Paginated<ActivityEntry>> {
    return this.clientsService.history(actor, id, query);
  }

  @Post()
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateClientDto): Promise<ClientView> {
    return this.clientsService.create(actor, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateClientDto,
  ): Promise<ClientView> {
    return this.clientsService.update(actor, id, dto);
  }

  // No DELETE: clients are archived, never removed.
  @Patch(':id/archive')
  archive(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<ClientView> {
    return this.clientsService.archive(actor, id);
  }

  @Patch(':id/unarchive')
  unarchive(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<ClientView> {
    return this.clientsService.unarchive(actor, id);
  }
}
