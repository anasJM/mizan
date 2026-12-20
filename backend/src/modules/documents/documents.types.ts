import type { CaseStatus } from '../cases/cases.types.js';

export const DOCUMENT_FILE_TYPES = ['PDF', 'DOCX'] as const;
export type DocumentFileType = (typeof DOCUMENT_FILE_TYPES)[number];

/** Codes stored in the database; the frontend shows French labels (Contrat, Jugement…). */
export const DOCUMENT_CATEGORIES = [
  'CONTRACT',
  'JUDGMENT',
  'PETITION',
  'SUMMONS',
  'REPORT',
  'CORRESPONDENCE',
  'ADMINISTRATIVE',
  'INVOICE',
  'OTHER',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/** UPLOADED after upload; the Day 6 AI pipeline moves it to PROCESSING, then READY or FAILED. */
export const PROCESSING_STATUSES = ['UPLOADED', 'PROCESSING', 'READY', 'FAILED'] as const;
export type ProcessingStatus = (typeof PROCESSING_STATUSES)[number];

/** Main language of a document, detected by the AI. */
export const DOCUMENT_LANGUAGES = ['fr', 'ar', 'other'] as const;
export type DocumentLanguage = (typeof DOCUMENT_LANGUAGES)[number];

/** What an extracted date could become in the calendar (Day 9: "Créer l'audience"). */
export const SUGGESTED_EVENT_TYPES = ['HEARING', 'MEETING', 'DEADLINE', 'REMINDER'] as const;
export type SuggestedEventType = (typeof SUGGESTED_EVENT_TYPES)[number];

/** A date the AI found in the document: a calendar day, with a time when the text gives one. */
export type ExtractedDate = {
  /** `YYYY-MM-DD` */
  date: string;
  /** `HH:mm`, 24 h */
  time?: string;
  label: string;
  suggestedEventType: SuggestedEventType;
};

/** 10 MB: Cloudinary's free-plan limit for raw files; the Vercel rewrite passes bodies this big. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 40;
export const MAX_TITLE_LENGTH = 200;

/** A document in a list (never its text). */
export type DocumentListItem = {
  id: string;
  title: string;
  originalName: string;
  fileType: DocumentFileType;
  size: number;
  category?: DocumentCategory;
  tags: string[];
  processingStatus: ProcessingStatus;
  processingError?: string;
  case: { id: string; reference: string; title: string; status: CaseStatus } | null;
  client: { id: string; displayName: string } | null;
  uploadedBy: { id: string; name: string } | null;
  createdAt: Date;
  updatedAt: Date;
};

/** What the signed-in user may do with the document (from CasePolicy on its case). */
export type DocumentPermissions = { edit: boolean; delete: boolean };

/** A document as `GET /documents/:id` returns it. */
export type DocumentView = DocumentListItem & {
  textLength: number;
  /** The beginning of the extracted text, to check it by eye. */
  textPreview: string;
  permissions: DocumentPermissions;
};
