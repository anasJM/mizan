import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../users/users.types.js';
import { CalendarQueryDto } from './dto/calendar-query.dto.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { EventsService } from './events.service.js';
import type { CalendarView, EventView } from './events.types.js';

// Every route: any signed-in user reaches the service, which answers 404 for an event (or case)
// they can't see, then checks the right to change it: 403.
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  /** Events and case deadlines between two instants, not paginated (100 days at most). */
  @Get()
  @Can.Anyone()
  calendar(
    @CurrentUser() actor: AuthUser,
    @Query() query: CalendarQueryDto,
  ): Promise<CalendarView> {
    return this.eventsService.calendar(actor, query);
  }

  @Get(':id')
  @Can.Anyone()
  findOne(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<EventView> {
    return this.eventsService.findOne(actor, id);
  }

  @Post()
  @Can.Anyone()
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateEventDto): Promise<EventView> {
    return this.eventsService.create(actor, dto);
  }

  @Patch(':id')
  @Can.Anyone()
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateEventDto,
  ): Promise<EventView> {
    return this.eventsService.update(actor, id, dto);
  }

  // Events can be deleted (a cancelled meeting); clients and cases are only archived.
  @Delete(':id')
  @Can.Anyone()
  @HttpCode(204)
  remove(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.eventsService.remove(actor, id);
  }
}
