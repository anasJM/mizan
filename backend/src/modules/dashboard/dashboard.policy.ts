import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../users/users.types.js';

@Policy()
export class DashboardPolicy {
  /** Who has how many cases: admins only. The rest of the dashboard is about the user's own cases. */
  viewWorkload(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN';
  }
}
