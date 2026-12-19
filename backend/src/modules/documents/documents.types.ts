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

/** 10 MB: Cloudinary's free-plan limit for raw files; the Vercel rewrite passes bodies this big. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 40;
export const MAX_TITLE_LENGTH = 200;
