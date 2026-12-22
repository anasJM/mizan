import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../users/users.types.js';
import type { CaseAssignment } from './cases.types.js';

/**
 * What a user may do with cases. Which cases they can SEE is decided by
 * CaseAccessService (admin: all; others: assigned ones). The record abilities
 * below are checked in CasesService after the case was found (404 first).
 */
@Policy()
export class CasePolicy {
  /** Route check: admins and lawyers open cases; assistants don't. */
  create(user: AuthUser | null): boolean {
    return user?.role === 'ADMIN' || user?.role === 'LAWYER';
  }

  /** Edit the case details and its assignees. */
  edit(user: AuthUser, assignment: CaseAssignment): boolean {
    return isAdminOrAssignedLawyer(user, assignment);
  }

  /** Change the status, archive and restore. */
  changeStatus(user: AuthUser, assignment: CaseAssignment): boolean {
    return isAdminOrAssignedLawyer(user, assignment);
  }

  /** Add, complete and remove deadlines: assistants too. */
  manageDeadlines(user: AuthUser, assignment: CaseAssignment): boolean {
    return isAdminOrAssigned(user, assignment);
  }

  /** Add, edit and delete the case's hearings, meetings and reminders: assistants too. */
  manageEvents(user: AuthUser, assignment: CaseAssignment): boolean {
    return isAdminOrAssigned(user, assignment);
  }

  /** Upload documents to the case and edit their title, category and tags: assistants too. */
  manageDocuments(user: AuthUser, assignment: CaseAssignment): boolean {
    return isAdminOrAssigned(user, assignment);
  }

  /** Delete a document of the case for good (file included): not assistants. */
  deleteDocuments(user: AuthUser, assignment: CaseAssignment): boolean {
    return isAdminOrAssignedLawyer(user, assignment);
  }
}

function isAdminOrAssignedLawyer(user: AuthUser, assignment: CaseAssignment): boolean {
  return user.role === 'ADMIN' || assignment.assignedLawyers.includes(user.id);
}

function isAdminOrAssigned(user: AuthUser, assignment: CaseAssignment): boolean {
  return (
    user.role === 'ADMIN' ||
    assignment.assignedLawyers.includes(user.id) ||
    assignment.assignedAssistants.includes(user.id)
  );
}
