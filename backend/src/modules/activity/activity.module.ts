import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ActivityService } from './activity.service.js';
import { ActivityLog, ActivityLogSchema } from './schemas/activity-log.schema.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: ActivityLog.name, schema: ActivityLogSchema }])],
  providers: [ActivityService],
  // Exported: any module that imports ActivityModule (clients, cases, documents)
  // can inject ActivityService. No controller: history is read through each feature's routes.
  exports: [ActivityService],
})
export class ActivityModule {}
