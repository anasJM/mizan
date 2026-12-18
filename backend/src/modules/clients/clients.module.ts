import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ActivityModule } from '../activity/activity.module.js';
import { ClientsController } from './clients.controller.js';
import { ClientPolicy } from './clients.policy.js';
import { ClientsService } from './clients.service.js';
import { Client, ClientSchema } from './schemas/client.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Client.name, schema: ClientSchema }]),
    // Gives ClientsService access to ActivityService (exported by ActivityModule).
    ActivityModule,
  ],
  controllers: [ClientsController],
  providers: [ClientsService, ClientPolicy],
  // Cases (Day 4) will need to read clients.
  exports: [ClientsService],
})
export class ClientsModule {}
