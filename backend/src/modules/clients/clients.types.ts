export const CLIENT_TYPES = ['PERSON', 'COMPANY'] as const;
export type ClientType = (typeof CLIENT_TYPES)[number];

export const CLIENT_STATUSES = ['ACTIVE', 'ARCHIVED'] as const;
export type ClientStatus = (typeof CLIENT_STATUSES)[number];

/** `?status=` on the list: one status, or both. */
export const CLIENT_STATUS_FILTERS = ['ACTIVE', 'ARCHIVED', 'ALL'] as const;
export type ClientStatusFilter = (typeof CLIENT_STATUS_FILTERS)[number];

/** The optional text fields a user can fill in, change or clear. */
export const CLIENT_TEXT_FIELDS = [
  'firstName',
  'lastName',
  'companyName',
  'cin',
  'ice',
  'email',
  'phone',
  'address',
  'city',
  'notes',
] as const;
export type ClientTextField = (typeof CLIENT_TEXT_FIELDS)[number];

/** Fields that only make sense for one type; removed when the type changes. */
export const PERSON_ONLY_FIELDS: readonly ClientTextField[] = ['cin'];
export const COMPANY_ONLY_FIELDS: readonly ClientTextField[] = ['companyName', 'ice'];

export type ClientValues = { type: ClientType } & Partial<Record<ClientTextField, string>>;

/** A client as the API returns it. */
export type ClientView = ClientValues & {
  id: string;
  status: ClientStatus;
  /** Company name for a company, "First Last" for a person. */
  displayName: string;
  createdBy: { id: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
};
