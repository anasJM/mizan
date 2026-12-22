import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccessModule } from '../access/access.module.js';
import { ActivityModule } from '../activity/activity.module.js';
import { AiModule } from '../ai/ai.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';
import { LegalDocument, LegalDocumentSchema } from './schemas/legal-document.schema.js';

// CasePolicy isn't imported here: @nestjs/authorization finds every @Policy() class in the app,
// so DocumentsService can check it although it is provided by CasesModule.
@Module({
  imports: [
    MongooseModule.forFeature([{ name: LegalDocument.name, schema: LegalDocumentSchema }]),
    AccessModule, // CaseAccessService: which cases (so documents) the user can see
    ActivityModule, // ActivityService: "Document ajouté / supprimé" on the client timeline
    StorageModule, // StorageService: private files on Cloudinary
    NotificationsModule, // NotificationsService: a deleted document drops its notification
    AiModule, // DocumentAnalysisWorker: woken up after an upload or "Relancer l'analyse"
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
