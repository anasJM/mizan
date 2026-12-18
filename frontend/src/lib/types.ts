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
