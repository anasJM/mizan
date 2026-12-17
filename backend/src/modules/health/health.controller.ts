import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { HealthService, type HealthStatus } from './health.service.js';

// Open to everyone: Render and the frontend status card call it without signing in.
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  check(): Promise<HealthStatus> {
    return this.healthService.check();
  }
}
