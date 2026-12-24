/** Questions in one conversation: keeps the stored record small, and old context isn't used anyway. */
export const MAX_EXCHANGES = 50;
export const MIN_QUESTION_LENGTH = 2;
export const MAX_QUESTION_LENGTH = 1_000;
export const MAX_CONVERSATION_TITLE_LENGTH = 80;

/** What the user thought of an answer. Private like the conversation: to count, not to show. */
export const FEEDBACKS = ['UP', 'DOWN'] as const;
export type Feedback = (typeof FEEDBACKS)[number];

/** A source cited in an answer, looked up again each time the conversation is read. */
export type SourceView = {
  /** The number used in the answer: [1]. */
  number: number;
  documentId: string;
  title: string;
  case: { id: string; reference: string } | null;
  /** Position of the passage in the document, from 0 (`GET /documents/:id/text?passage=`). */
  chunkIndex: number;
  /** The passage the AI read. Null when the document was deleted. */
  excerpt: string | null;
  deleted: boolean;
};

/** One question and its answer. */
export type ExchangeView = {
  id: string;
  question: string;
  /** Null when `hidden`. */
  answer: string | null;
  sources: SourceView[];
  /** The answer was written from a case the user can no longer access. */
  hidden: boolean;
  feedback: Feedback | null;
  askedAt: Date;
};

/** The case a conversation is limited to. */
export type ConversationCase = { id: string; reference: string; title: string };

export type ConversationListItem = {
  id: string;
  title: string;
  /** Null: every case of the user, or a case they can no longer access (`caseLost`). */
  case: ConversationCase | null;
  /** Limited to a case the user can no longer access: it can be read or deleted, not continued. */
  caseLost: boolean;
  updatedAt: Date;
};

/** `GET /assistant/conversations/:id`. */
export type ConversationView = ConversationListItem & { exchanges: ExchangeView[] };

/** `POST /assistant/chat`. */
export type ChatResponse = {
  conversation: ConversationListItem;
  exchange: ExchangeView;
  /** Documents not indexed yet: the answer can't take them into account. */
  pendingCount: number;
};
