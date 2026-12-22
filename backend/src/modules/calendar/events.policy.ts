import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../users/users.types.js';

/**
 * Events WITHOUT a case. For an event of a case, CasePolicy.manageEvents decides.
 * Checked in EventsService, after the event was found (404 first).
 */
@Policy()
export class EventPolicy {
  /** Edit and delete: the person who created it, or an admin. Participants only see it. */
  manage(user: AuthUser, event: { createdBy: string }): boolean {
    return user.role === 'ADMIN' || event.createdBy === user.id;
  }
}
