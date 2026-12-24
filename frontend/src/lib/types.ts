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
  /** Only where several clients are mixed (dashboard). */
  client?: { id: string; displayName: string };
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
    /** Add, edit and delete the case's hearings, meetings and reminders. */
    manageEvents: boolean;
  };
};

export type EventType = "HEARING" | "MEETING" | "REMINDER";
export type EventCase = { id: string; reference: string; title: string; status: CaseStatus; court?: string };

/** A hearing, meeting or reminder. `start` and `end` are instants: show them with lib/firm-time. */
export type CalendarEvent = {
  id: string;
  title: string;
  type: EventType;
  start: string;
  end?: string;
  location?: string;
  case: EventCase | null;
  /** The document its date came from; null without one, or when it was deleted since. */
  sourceDocument: { id: string; title: string } | null;
  participants: Assignee[];
  reminderMinutesBefore?: number;
  createdBy: { id: string; name: string } | null;
  /** Edit and delete; false when the case is archived. */
  permissions: { manage: boolean };
};

/** A case deadline in the calendar: read-only there. */
export type CalendarDeadline = Omit<Deadline, "doneAt"> & { case: EventCase };

/** GET /events?from=&to= */
export type CalendarData = { events: CalendarEvent[]; deadlines: CalendarDeadline[] };

/** GET /cases/:id/overview: what the case page shows around the case itself. */
export type CaseOverview = {
  /** Today's hearing counts until the end of the day. */
  nextHearing: CalendarEvent | null;
  /** The next ones only, earliest first; `counts` covers all of them. */
  upcomingEvents: CalendarEvent[];
  /** The latest ones only, newest first. */
  recentDocuments: DocumentListItem[];
  activity: ActivityEntry[];
  counts: { documents: number; upcomingEvents: number };
};

export type DashboardPeriod = "30d" | "90d" | "12m";
/** Two calendar days, both included. */
type DayRange = { from: string; to: string };

/** GET /dashboard?period=: counted on the cases the user can see (all of them for an admin). */
export type Dashboard = {
  period: DashboardPeriod;
  range: DayRange;
  kpis: {
    activeCases: { value: number; opened: number; openedPrevious: number };
    hearingsThisWeek: { value: number; previous: number };
    /** `previous`: overdue when the period began. */
    overdueDeadlines: { value: number; previous: number; caseCount: number };
    analyzedDocuments: { value: number; previous: number };
  };
  /** Hearings and meetings of today and tomorrow; `next` is the first one after them. */
  agenda: { items: CalendarEvent[]; hasMore: boolean; next: CalendarEvent | null };
  /** Not done, overdue or due within 7 days; `items` holds the first ones only. */
  deadlines: { items: CalendarDeadline[]; total: number; overdueCount: number; overdueCaseCount: number };
  charts: {
    casesByStatus: Record<CaseStatus, number>;
    /** Ongoing cases only. */
    casesByType: Record<CaseType, number>;
    newCases: { unit: "WEEK" | "MONTH"; buckets: (DayRange & { count: number })[] };
    deadlineWeeks: (DayRange & { todo: number; done: number })[];
    /** Admins only. */
    lawyerWorkload?: (Assignee & { count: number })[];
  };
  activity: ActivityEntry[];
  /** Waiting for the AI or being read; `items` holds the first ones only. */
  pendingDocuments: { items: DocumentListItem[]; total: number };
};

export type NotificationType = "EVENT_REMINDER" | "DEADLINE_REMINDER" | "DOCUMENT_READY" | "DOCUMENT_FAILED";

/** A line of the bell. Not "Notification": the browser already has a class of that name. */
export type AppNotification = {
  id: string;
  type: NotificationType;
  /** The event, deadline or document. */
  entityId: string;
  case: { id: string; reference: string } | null;
  details: {
    title: string;
    /** EVENT_REMINDER only. */
    eventType?: EventType;
    start?: string;
    /** DEADLINE_REMINDER only, "YYYY-MM-DD". */
    dueDate?: string;
  };
  read: boolean;
  createdAt: string;
};

/** GET /notifications: the 20 latest; `unreadCount` counts the older ones too. */
export type NotificationList = { items: AppNotification[]; unreadCount: number };

/** An active colleague: case assignees, event participants (GET /users/assignable). */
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

export type DocumentLanguage = "fr" | "ar" | "other";
export type SuggestedEventType = "HEARING" | "MEETING" | "DEADLINE" | "REMINDER";

/** A date the AI found in a document. */
export type ExtractedDate = {
  /** Calendar day "YYYY-MM-DD" (show with formatDay). */
  date: string;
  /** "HH:mm", 24 h, only when the document gives a time. */
  time?: string;
  /** In the document's language. */
  label: string;
  suggestedEventType: SuggestedEventType;
};

/** An AI suggestion about a case, with the documents it is based on. */
export type CaseSuggestion = { text: string; documents: { id: string; title: string }[] };

/** `POST /cases/:id/recommendations`. Not stored; always shown with "à vérifier". */
export type CaseRecommendations = {
  nextSteps: CaseSuggestion[];
  missingDocuments: CaseSuggestion[];
  risks: CaseSuggestion[];
  /** Analysed documents the AI read. */
  documentCount: number;
  /** Documents without an analysis: the AI saw only their titles. */
  notAnalyzedCount: number;
  /** Analysed documents left out because the case has too many. */
  omittedCount: number;
  generatedAt: string;
};

/** `POST /documents/:id/french-summary`. */
export type FrenchSummary = { summary: string; keyPoints: string[] };

/** The AI analysis of a READY document. Generated by AI: always shown with "à vérifier". */
export type DocumentAnalysis = {
  language: DocumentLanguage;
  /** The AI's category, even when the user chose another one (DocumentListItem.category). */
  category: DocumentCategory;
  /** 0–1 */
  categoryConfidence: number;
  /** In the document's language. */
  summary: string;
  keyPoints: string[];
  /** The summary translated on demand; null until someone asks for it, or for a French document. */
  french: FrenchSummary | null;
  extractedDates: ExtractedDate[];
  /** Long document: the AI read only its start and its end. */
  truncated: boolean;
  analyzedAt: string;
};

/** A document as GET /documents/:id returns it. */
export type DocumentView = DocumentListItem & {
  /** Characters in the extracted text (`GET /documents/:id/text`); 0 for a scan. */
  textLength: number;
  /** Null until processingStatus is READY. */
  analysis: DocumentAnalysis | null;
  /** Null until the document is searchable (indexed after its analysis, when it has text). */
  searchIndex: { indexedAt: string; chunkCount: number; truncated: boolean } | null;
  /**
   * From the case's rules; an archived case is read-only on top of that.
   * reanalyze: "Relancer l'analyse", only after a FAILED analysis of a document with text.
   */
  permissions: { edit: boolean; delete: boolean; reanalyze: boolean };
};

/** Positions in a text: `end` is excluded, like `String.slice`. */
export type TextRange = { start: number; end: number };

/** GET /documents/:id/text?passage=: the whole extracted text, and where the passage is in it. */
export type DocumentText = { text: string; passage: TextRange | null };

/** A passage of a document that matches a semantic search. */
export type SearchExcerpt = {
  /** Position of the passage in the document, from 0. */
  chunkIndex: number;
  text: string;
  /** Similarity from 0 to 1. */
  score: number;
  /** The part to show first; null when none stands out (often a passage in another language). */
  focus: TextRange | null;
  /** The question's words, and the dates or amounts it asks for. */
  matches: TextRange[];
};

/** A document in the semantic search results, with its best passages (best first). */
export type SemanticSearchHit = {
  document: {
    id: string;
    title: string;
    fileType: DocumentFileType;
    category?: DocumentCategory;
    language?: DocumentLanguage;
  };
  case: { id: string; reference: string; title: string; status: CaseStatus } | null;
  client: { id: string; displayName: string } | null;
  score: number;
  excerpts: SearchExcerpt[];
};

/** POST /search/semantic. */
export type SemanticSearchResponse = {
  results: SemanticSearchHit[];
  /** Even the best result is a weak match: shown with a warning. */
  weakMatch: boolean;
  /** Searched documents not indexed yet: they can't appear in the results. */
  pendingCount: number;
};

/** A document cited in an answer of the assistant. */
export type ChatSource = {
  /** [1] in the answer. */
  number: number;
  documentId: string;
  title: string;
  case: { id: string; reference: string } | null;
  /** Position of the passage in the document, from 0. */
  chunkIndex: number;
  /** The passage the AI read; null when it can't be shown any more. */
  excerpt: string | null;
  deleted: boolean;
};

/** What the user thought of an answer. */
export type Feedback = "UP" | "DOWN";

/** A question to the assistant and its answer. Generated by AI: always shown with "à vérifier". */
export type Exchange = {
  id: string;
  question: string;
  /** Null when `hidden`: built on a case the user can no longer access. */
  answer: string | null;
  sources: ChatSource[];
  hidden: boolean;
  feedback: Feedback | null;
  askedAt: string;
};

export type ConversationListItem = {
  id: string;
  title: string;
  /** The one case it searches; null: all of the user's cases, or a lost one (`caseLost`). */
  case: { id: string; reference: string; title: string } | null;
  caseLost: boolean;
  updatedAt: string;
};

/** GET /assistant/conversations/:id. */
export type ConversationView = ConversationListItem & { exchanges: Exchange[] };

/** POST /assistant/chat. */
export type ChatResponse = {
  conversation: ConversationListItem;
  exchange: Exchange;
  /** Documents not indexed yet: the AI couldn't read them. */
  pendingCount: number;
};
