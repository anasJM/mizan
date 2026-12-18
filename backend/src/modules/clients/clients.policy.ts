import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../users/users.types.js';

/**
 * Who may view, create, edit and archive clients: every signed-in role
 * (clients are shared across the firm, see docs/02-scope.md).
 */
@Policy()
export class ClientPolicy {
  manage(user: AuthUser | null): boolean {
    return user !== null;
  }
}
