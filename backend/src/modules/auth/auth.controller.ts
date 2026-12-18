import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { CookieOptions, Response } from 'express';
import type { Env } from '../../config/env.validation.js';
import type { AuthUser } from '../users/users.types.js';
import { AUTH_COOKIE, AUTH_TTL_MS } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { LoginDto } from './dto/login.dto.js';
import { loginTracker } from './login-tracker.js';

@Controller('auth')
export class AuthController {
  private readonly cookieOptions: CookieOptions;

  constructor(
    private readonly authService: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.cookieOptions = {
      httpOnly: true, // JavaScript in the browser can't read it
      sameSite: 'lax', // not sent on cross-site POSTs (CSRF)
      secure: config.get('NODE_ENV', { infer: true }) === 'production', // HTTPS only in prod
      path: '/',
    };
  }

  // @Public(): skips the global auth guard (you can't be signed in yet).
  // 5 attempts per minute per IP + email against password guessing (see login-tracker.ts).
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000, getTracker: loginTracker } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    // passthrough: we only set a cookie; Nest still sends the returned value.
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthUser> {
    const { user, token } = await this.authService.login(dto.email, dto.password);
    res.cookie(AUTH_COOKIE, token, { ...this.cookieOptions, maxAge: AUTH_TTL_MS });
    return user;
  }

  // Public so an expired session can still log out cleanly.
  @Public()
  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie(AUTH_COOKIE, this.cookieOptions);
  }

  // Any signed-in user may read their own profile.
  @Can.Anyone()
  @Get('me')
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }
}
