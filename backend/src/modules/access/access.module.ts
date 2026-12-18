import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Case, CaseSchema } from '../cases/schemas/case.schema.js';
import { CaseAccessService } from './case-access.service.js';

@Module({
  // Registers the Case model here too (a model can be registered in several modules),
  // so this module doesn't import CasesModule and no circular import appears.
  imports: [MongooseModule.forFeature([{ name: Case.name, schema: CaseSchema }])],
  providers: [CaseAccessService],
  // Cases, clients (history), and later documents, events, search and AI import AccessModule.
  exports: [CaseAccessService],
})
export class AccessModule {}
