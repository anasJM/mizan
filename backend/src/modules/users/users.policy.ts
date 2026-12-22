import { Policy } from '@nestjs/authorization';
import type { AuthUser } from './users.types.js';

@Policy()
export class UserPolicy {
  /** Manage user accounts: admins only. */
  manage(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN';
  }

  /**
   * See the names and roles of active colleagues, to pick a case's assignees or an event's
   * participants. Everyone in the firm: assistants plan meetings too.
   */
  listAssignable(user: AuthUser | null): boolean {
    return user !== null;
  }
}
