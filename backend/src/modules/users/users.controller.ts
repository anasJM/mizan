import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserPolicy } from './users.policy.js';
import { UsersService } from './users.service.js';
import type { AssignableUser, AuthUser, Paginated } from './users.types.js';

// Checks are per route: a class-level @Can would also apply to /users/assignable (checks add up).
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Declared before any `:id` route (Express matches routes in order).
  @Get('assignable')
  @Can(UserPolicy, 'listAssignable')
  assignable(): Promise<AssignableUser[]> {
    return this.usersService.listAssignable();
  }

  @Get()
  @Can(UserPolicy, 'manage')
  list(@Query() query: PaginationQueryDto): Promise<Paginated<AuthUser>> {
    return this.usersService.list(query);
  }

  @Post()
  @Can(UserPolicy, 'manage')
  create(@Body() dto: CreateUserDto): Promise<AuthUser> {
    return this.usersService.create(dto);
  }

  // No DELETE: accounts are deactivated (isActive: false), never removed.
  @Patch(':id')
  @Can(UserPolicy, 'manage')
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateUserDto,
  ): Promise<AuthUser> {
    return this.usersService.update(actor, id, dto);
  }
}
