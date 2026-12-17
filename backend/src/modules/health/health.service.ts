import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

export type HealthStatus = {
  status: 'ok';
  db: 'up' | 'down';
};

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async check(): Promise<HealthStatus> {
    return { status: 'ok', db: (await this.isDbUp()) ? 'up' : 'down' };
  }

  private async isDbUp(): Promise<boolean> {
    const db = this.connection.db;
    if (!db) return false;
    try {
      await db.admin().ping();
      return true;
    } catch (error) {
      this.logger.warn(`MongoDB ping failed: ${String(error)}`);
      return false;
    }
  }
}
