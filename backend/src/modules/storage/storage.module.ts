import { Module } from '@nestjs/common';
import { StorageService } from './storage.service.js';

/** File storage (Cloudinary). Exported so feature modules (documents) can inject StorageService. */
@Module({
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
