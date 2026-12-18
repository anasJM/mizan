import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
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
    // CaseAccessService: the history hides entries about cases the reader can't access.
    AccessModule,
  ],
  controllers: [ClientsController],
  providers: [ClientsService, ClientPolicy],
  // CasesService reads clients (a new case needs an active client).
  exports: [ClientsService],
})
export class ClientsModule {}
