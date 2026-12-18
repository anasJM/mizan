// Shapes returned by the backend API (see backend/src/modules/*/).

export type Role = "ADMIN" | "LAWYER" | "ASSISTANT";

export type User = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
};

export type ClientType = "PERSON" | "COMPANY";
export type ClientStatus = "ACTIVE" | "ARCHIVED";

/** PERSON: firstName + lastName (+ cin). COMPANY: companyName (+ ice), optional representative. */
export type Client = {
  id: string;
  type: ClientType;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  cin?: string;
  ice?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  notes?: string;
  status: ClientStatus;
  /** Company name for a company, "First Last" for a person. */
  displayName: string;
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type ActivityAction =
  | "CREATED"
  | "UPDATED"
  | "ARCHIVED"
  | "UNARCHIVED"
  | "STATUS_CHANGED"
  | "CASE_OPENED"
  | "DOCUMENT_ADDED";

/** One line of a client's history timeline. */
export type ActivityEntry = {
  id: string;
  entityType: "CLIENT" | "CASE" | "DOCUMENT" | "EVENT";
  entityId: string;
  /** The case the entry is about (case and document entries). */
  caseId?: string;
  action: ActivityAction;
  user: { id: string; name: string } | null;
  details?: { fields?: string[]; from?: string; to?: string; label?: string };
  createdAt: string;
};

export type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
};

export type CaseType =
  | "CIVIL"
  | "COMMERCIAL"
  | "PENAL"
  | "FAMILY"
  | "LABOR"
  | "ADMINISTRATIVE"
  | "OTHER";
export type CaseStatus = "OPEN" | "IN_PROGRESS" | "AWAITING_HEARING" | "CLOSED" | "ARCHIVED";

export type Assignee = { id: string; name: string; isActive: boolean };

/** A case deadline; `dueDate` is a calendar day, "YYYY-MM-DD". */
export type Deadline = {
  id: string;
  title: string;
  dueDate: string;
  done: boolean;
  doneAt?: string;
};

/** A case (dossier) in a list. */
export type CaseListItem = {
  id: string;
  reference: string;
  title: string;
  type: CaseType;
  status: CaseStatus;
  court?: string;
  opposingParty?: string;
  client: { id: string; displayName: string; status: ClientStatus } | null;
  assignedLawyers: Assignee[];
  assignedAssistants: Assignee[];
  /** Deadlines not done whose day has passed (by the server's UTC day). */
  overdueCount: number;
  /** The earliest deadline not done yet, overdue or not. */
  nextDeadline: Deadline | null;
  createdAt: string;
  updatedAt: string;
};

/** A case as GET /cases/:id returns it, with what the signed-in user may do on it. */
export type Case = CaseListItem & {
  description?: string;
  createdBy: { id: string; name: string } | null;
  /** Sorted by due day. */
  deadlines: Deadline[];
  permissions: { edit: boolean; changeStatus: boolean; manageDeadlines: boolean };
};

/** An active user who can be assigned to a case (GET /users/assignable). */
export type AssignableUser = { id: string; name: string; role: Role };
