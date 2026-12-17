import { Injectable, type ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AuthenticationError,
  AuthenticationProvider,
  AuthenticationRegistry,
  type AuthenticationResult,
} from '@nestjs/authentication';
import type { Request } from 'express';
import { UsersService } from '../users/users.service.js';
import type { AuthUser } from '../users/users.types.js';
import { AUTH_COOKIE, type JwtPayload } from './auth.constants.js';

/**
 * Tells the global authentication guard how to recognise a signed-in user:
 * read the JWT from the httpOnly cookie, verify it, then load the user from
 * the database on every request (so a deactivated user or a changed role
 * takes effect at once; the role is never read from the token).
 */
@Injectable()
export class CookieJwtProvider extends AuthenticationProvider<AuthUser> {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async authenticate(context: ExecutionContext): Promise<AuthenticationResult<AuthUser> | null> {
    const request = context.switchToHttp().getRequest<Request>();
    const token: unknown = request.cookies?.[AUTH_COOKIE];
    if (typeof token !== 'string' || !token) return null; // no credentials: 401

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new AuthenticationError('Session expirée, veuillez vous reconnecter');
    }

    const user = await this.users.findActiveById(payload.sub);
    if (!user) throw new AuthenticationError('Session expirée, veuillez vous reconnecter');
    return { user };
  }
}
