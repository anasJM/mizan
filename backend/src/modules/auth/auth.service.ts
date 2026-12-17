import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PasswordHasher } from '@nestjs/authentication';
import { UsersService } from '../users/users.service.js';
import type { AuthUser } from '../users/users.types.js';
import type { JwtPayload } from './auth.constants.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwt: JwtService,
  ) {}

  /** Checks the credentials and returns the user and a signed JWT. */
  async login(email: string, password: string): Promise<{ user: AuthUser; token: string }> {
    const found = await this.users.findCredentials(email);
    // Always run the hash check (a dummy one when the email is unknown),
    // so the response time doesn't reveal which emails have an account.
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!valid || !found || !found.user.isActive) {
      throw new UnauthorizedException('Email ou mot de passe incorrect');
    }

    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(found.user.id, password);
    }

    const payload: JwtPayload = { sub: found.user.id };
    return { user: found.user, token: await this.jwt.signAsync(payload) };
  }
}
