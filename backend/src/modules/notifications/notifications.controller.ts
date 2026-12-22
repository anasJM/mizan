import { Body, Controller, Get, HttpCode, Param, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../users/users.types.js';
import { MarkAllReadDto } from './dto/mark-all-read.dto.js';
import { NotificationsService } from './notifications.service.js';
import type { NotificationList } from './notifications.types.js';

// Any signed-in user, but only their own: the service filters every query on the user.
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @Can.Anyone()
  latest(@CurrentUser() actor: AuthUser): Promise<NotificationList> {
    return this.notificationsService.latest(actor);
  }

  @Patch('read')
  @Can.Anyone()
  @HttpCode(204)
  markAllRead(@CurrentUser() actor: AuthUser, @Body() dto: MarkAllReadDto): Promise<void> {
    return this.notificationsService.markAllRead(actor, new Date(dto.until));
  }

  @Patch(':id/read')
  @Can.Anyone()
  @HttpCode(204)
  markRead(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
  ): Promise<void> {
    return this.notificationsService.markRead(actor, id);
  }
}
