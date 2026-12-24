import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.validation.js';
import { DocumentAnalysisWorker } from './modules/ai/document-analysis.worker.js';
import { NotificationScheduler } from './modules/notifications/notification-scheduler.js';

const KEEP_ALIVE_MS = 120_000;

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  // Render sits behind one proxy: req.ip comes from X-Forwarded-For. Behind the Vercel
  // rewrite that is Vercel's IP, not the visitor's, so the login limit keys on the email.
  app.set('trust proxy', 1);
  app.use(helmet());
  // Fills req.cookies, where CookieJwtProvider reads the auth token.
  app.use(cookieParser());
  // Browsers go through the Next.js /api rewrite (same origin);
  // CORS only matters for direct calls from the frontend URL.
  app.enableCors({
    origin: config.get('FRONTEND_URL', { infer: true }),
    credentials: true,
  });
  // Every request body/query is checked against its DTO; unknown fields are rejected.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  // Render provides PORT and needs the app bound to 0.0.0.0.
  await app.listen(config.get('PORT', { infer: true }), '0.0.0.0');

  // Node closes an idle connection after 5 s. The Next.js rewrite and Render's proxy keep theirs
  // longer: a request sent just as it closes failed with a 500 (ECONNRESET). So they close first.
  const server = app.getHttpServer();
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  server.headersTimeout = KEEP_ALIVE_MS + 5_000;

  // Background work runs only in the real server, never in `npm run seed` (same modules).
  app.get(DocumentAnalysisWorker).start();
  await app.get(NotificationScheduler).start();
}
await bootstrap();
