import { Policy } from '@nestjs/authorization';
import type { AuthUser } from './users.types.js';

/** Who may manage user accounts: admins only. */
@Policy()
export class UserPolicy {
  manage(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN';
  }
}
