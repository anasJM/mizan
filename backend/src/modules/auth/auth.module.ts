import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { Env } from '../../config/env.validation.js';
import { UsersModule } from '../users/users.module.js';
import { AUTH_TTL_MS } from './auth.constants.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CookieJwtProvider } from './cookie-jwt.provider.js';

@Module({
  imports: [
    UsersModule,
    // Signs and verifies our JWTs (HS256) with JWT_SECRET from the validated env.
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        secret: config.get('JWT_SECRET', { infer: true }),
        signOptions: { expiresIn: AUTH_TTL_MS / 1000 },
      }),
    }),
  ],
  controllers: [AuthController],
  // CookieJwtProvider registers itself with the global auth guard when Nest creates it.
  providers: [AuthService, CookieJwtProvider],
})
export class AuthModule {}
