import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../users/users.types.js';

@Policy()
export class DashboardPolicy {
  /** Figures for the whole firm (cases by status, documents, clients): admins only. */
  viewStats(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN';
  }
}
