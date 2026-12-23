export const ENTITY_TYPES = ['CLIENT', 'CASE', 'DOCUMENT', 'EVENT'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const ACTIVITY_ACTIONS = [
  'CREATED',
  'UPDATED',
  'ARCHIVED',
  'UNARCHIVED',
  'STATUS_CHANGED',
  'CASE_OPENED',
  'DOCUMENT_ADDED',
  // A document removed for good (clients and cases are archived, never deleted).
  'DELETED',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/** Extra facts about an entry; the frontend turns them into French text. */
export type ActivityDetails = {
  /** Field names that changed (UPDATED). */
  fields?: string[];
  /** Old and new value (STATUS_CHANGED). */
  from?: string;
  to?: string;
  /** A name to show, e.g. a case reference or a document title. */
  label?: string;
};

/** What a feature service passes to ActivityService.log(). */
export type NewActivity = {
  entityType: EntityType;
  entityId: string;
  action: ActivityAction;
  userId: string;
  /** The client whose history timeline shows this entry. */
  clientId?: string;
  /** The case involved, so entries can be hidden from users without access to it. */
  caseId?: string;
  details?: ActivityDetails;
};

/** An entry as the API returns it. */
export type ActivityEntry = {
  id: string;
  entityType: EntityType;
  entityId: string;
  /** The case the entry is about (case and document entries). */
  caseId?: string;
  /** The client whose timeline shows the entry; only in lists that mix several clients. */
  client?: { id: string; displayName: string };
  action: ActivityAction;
  user: { id: string; name: string } | null;
  details?: ActivityDetails;
  createdAt: Date;
};
