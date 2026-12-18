import { Policy } from '@nestjs/authorization';
import type { AuthUser } from './users.types.js';

@Policy()
export class UserPolicy {
  /** Manage user accounts: admins only. */
  manage(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN';
  }

  /** See the names of active users to assign them to a case: whoever can create cases. */
  listAssignable(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN' || user?.role === 'LAWYER';
  }
}
