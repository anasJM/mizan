import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { AuthUser } from '../users/users.types.js';
import { DashboardService } from './dashboard.service.js';
import type { DashboardView } from './dashboard.types.js';
import { DashboardQueryDto } from './dto/dashboard-query.dto.js';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /** Every signed-in user, each with their own cases; the lawyers' workload only for an admin. */
  @Get()
  @Can.Anyone()
  overview(
    @CurrentUser() actor: AuthUser,
    @Query() { period }: DashboardQueryDto,
  ): Promise<DashboardView> {
    return this.dashboardService.overview(actor, period);
  }
}
