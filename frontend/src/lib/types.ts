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
  | "DOCUMENT_ADDED"
  | "DELETED";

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
  permissions: {
    edit: boolean;
    changeStatus: boolean;
    manageDeadlines: boolean;
    /** Upload documents to the case and edit them. */
    manageDocuments: boolean;
  };
};

/** An active user who can be assigned to a case (GET /users/assignable). */
export type AssignableUser = { id: string; name: string; role: Role };

export type DocumentFileType = "PDF" | "DOCX";
export type DocumentCategory =
  | "CONTRACT"
  | "JUDGMENT"
  | "PETITION"
  | "SUMMONS"
  | "REPORT"
  | "CORRESPONDENCE"
  | "ADMINISTRATIVE"
  | "INVOICE"
  | "OTHER";
/** UPLOADED after upload; the AI pipeline (Day 6) moves it to PROCESSING, then READY or FAILED. */
export type ProcessingStatus = "UPLOADED" | "PROCESSING" | "READY" | "FAILED";

/** A document in a list (GET /documents). */
export type DocumentListItem = {
  id: string;
  title: string;
  originalName: string;
  fileType: DocumentFileType;
  /** Bytes. */
  size: number;
  category?: DocumentCategory;
  /** Lowercase. */
  tags: string[];
  processingStatus: ProcessingStatus;
  processingError?: string;
  case: { id: string; reference: string; title: string; status: CaseStatus } | null;
  client: { id: string; displayName: string } | null;
  uploadedBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
};

/** A document as GET /documents/:id returns it. */
export type DocumentView = DocumentListItem & {
  textLength: number;
  /** The first ~1,500 characters of the extracted text. */
  textPreview: string;
  /** From the case's rules; an archived case is read-only on top of that. */
  permissions: { edit: boolean; delete: boolean };
};
