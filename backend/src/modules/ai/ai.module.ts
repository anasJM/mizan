import { Module } from '@nestjs/common';
import { AiService } from './ai.service.js';

/**
 * Every model call goes through AiService (LangChain.js + NVIDIA API catalog).
 * Exported so feature modules that import AiModule can inject it.
 */
@Module({
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
