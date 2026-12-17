import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserPolicy } from './users.policy.js';
import { UsersService } from './users.service.js';
import type { AuthUser, Paginated } from './users.types.js';

// Every route here: signed in (global auth guard) AND admin (UserPolicy.manage).
@Can(UserPolicy, 'manage')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list(@Query() query: PaginationQueryDto): Promise<Paginated<AuthUser>> {
    return this.usersService.list(query);
  }

  @Post()
  create(@Body() dto: CreateUserDto): Promise<AuthUser> {
    return this.usersService.create(dto);
  }

  // No DELETE: accounts are deactivated (isActive: false), never removed.
  @Patch(':id')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<AuthUser> {
    return this.usersService.update(actor, id, dto);
  }
}
