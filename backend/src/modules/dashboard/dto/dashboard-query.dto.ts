import { IsIn, IsOptional } from 'class-validator';
import { DASHBOARD_PERIODS, type DashboardPeriod } from '../dashboard-periods.js';

/** `GET /dashboard?period=30d|90d|12m`. */
export class DashboardQueryDto {
  @IsOptional()
  @IsIn(DASHBOARD_PERIODS)
  period: DashboardPeriod = '30d';
}
