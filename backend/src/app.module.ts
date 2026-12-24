import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ThrottlerModule } from '@nestjs/throttler';
import { validate, type Env } from './config/env.validation.js';
import { AssistantModule } from './modules/assistant/assistant.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CalendarModule } from './modules/calendar/calendar.module.js';
import { CaseOverviewModule } from './modules/case-overview/case-overview.module.js';
import { CasesModule } from './modules/cases/cases.module.js';
import { ClientsModule } from './modules/clients/clients.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { DocumentsModule } from './modules/documents/documents.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { RecommendationsModule } from './modules/recommendations/recommendations.module.js';
import { SearchModule } from './modules/search/search.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    // Loads .env, validates it, and makes ConfigService available everywhere.
    ConfigModule.forRoot({ isGlobal: true, validate }),
    // One shared MongoDB connection, configured from the validated env.
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        uri: config.get('MONGODB_URI', { infer: true }),
        // Kept open: a page like the dashboard sends about 15 queries at once, and opening a
        // connection to Atlas takes several round trips (16 at once: 0.5 to 0.9 s, open: 0.07 s).
        minPoolSize: 10,
      }),
    }),
    // Global guard: every route needs a signed-in user unless marked @Public().
    // Users come from CookieJwtProvider (AuthModule). Must come BEFORE AuthorizationModule.
    AuthenticationModule.forRoot({}),
    // Global guard: every route must declare who may call it (@Can, @Can.Anyone or @Public).
    AuthorizationModule.forRoot(),
    // Rate-limit settings; only routes with ThrottlerGuard use them (login, AI routes).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    HealthModule,
    UsersModule,
    AuthModule,
    ClientsModule,
    CasesModule,
    DocumentsModule,
    SearchModule,
    AssistantModule,
    CalendarModule,
    DashboardModule,
    NotificationsModule,
    RecommendationsModule,
    CaseOverviewModule,
  ],
})
export class AppModule {}
