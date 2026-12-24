import { z } from 'zod';
import {
  DOCUMENT_CATEGORIES,
  SUGGESTED_EVENT_TYPES,
  type DocumentCategory,
  type DocumentLanguage,
  type ExtractedDate,
  type SuggestedEventType,
} from '../documents/documents.types.js';

/**
 * What the model must return for one document.
 * Deliberately LOOSE (plain strings and numbers, no min/max, no enums): `withStructuredOutput`
 * validates against this schema, and one out-of-range value (a confidence of 1.2, a category
 * the model made up) would otherwise fail the whole document. `sanitizeAnalysis` cleans it up.
 */
export const documentAnalysisModelSchema = z.object({
  language: z.string().describe("Langue principale du document : 'fr', 'ar' ou 'other'"),
  category: z
    .string()
    .describe(`Code de la catégorie, exactement un parmi : ${DOCUMENT_CATEGORIES.join(', ')}`),
  categoryConfidence: z.number().describe('Confiance dans la catégorie, entre 0 et 1'),
  summary: z.string().describe('Résumé en 2 à 4 phrases, dans la langue du document'),
  keyPoints: z
    .array(z.string())
    .nullish()
    .describe('3 à 5 points clés courts, dans la langue du document'),
  extractedDates: z
    .array(
      z.object({
        date: z.string().describe('Date au format AAAA-MM-JJ'),
        time: z.string().nullish().describe("Heure au format HH:mm, seulement si le texte l'indique"),
        label: z.string().describe('À quoi correspond cette date, en quelques mots'),
        suggestedEventType: z
          .string()
          .describe(`Type d'événement, un parmi : ${SUGGESTED_EVENT_TYPES.join(', ')}`),
      }),
    )
    .nullish()
    .describe('Dates importantes écrites en entier dans le document (jour, mois et année)'),
});
export type DocumentAnalysisModelOutput = z.infer<typeof documentAnalysisModelSchema>;

/** A clean analysis, ready to be stored on the document. */
export type DocumentAnalysisResult = {
  language: DocumentLanguage;
  category: DocumentCategory;
  categoryConfidence: number;
  summary: string;
  keyPoints: string[];
  extractedDates: ExtractedDate[];
};

/** Above this, the model gets the start and the end of the text (one call, free tier). */
export const MAX_ANALYSIS_CHARS = 12_000;
const HEAD_CHARS = 9_000;
const TAIL_CHARS = 3_000;
/** How far we look for a space to avoid cutting a word in two. */
const WORD_BOUNDARY_WINDOW = 200;
const MAX_TITLE_CHARS = 200;

const MAX_SUMMARY_CHARS = 2_000;
const MAX_KEY_POINTS = 6;
const MAX_KEY_POINT_CHARS = 300;
const MAX_DATES = 10;
const MAX_LABEL_CHARS = 200;

/** `<document>` and `</document>` in any case, with or without attributes. */
const DOCUMENT_TAG = /<\s*\/?\s*document\b[^>]*>/gi;

/**
 * Text sent to the model. The document's own `<document>` tags are removed, so a file can't
 * close the data block of the prompt and add instructions after it. A long text keeps its start
 * (parties, subject, hearing date) and its end (a judgment's ruling, signature dates).
 */
export function prepareDocumentText(
  title: string,
  text: string,
): { title: string; text: string; truncated: boolean } {
  const cleanTitle = title.replace(DOCUMENT_TAG, ' ').trim().slice(0, MAX_TITLE_CHARS);
  const clean = text.replace(DOCUMENT_TAG, ' ').trim();
  if (clean.length <= MAX_ANALYSIS_CHARS) {
    return { title: cleanTitle, text: clean, truncated: false };
  }

  let head = clean.slice(0, HEAD_CHARS);
  const lastSpace = head.search(/\s\S*$/);
  if (lastSpace >= HEAD_CHARS - WORD_BOUNDARY_WINDOW) head = head.slice(0, lastSpace);

  let tail = clean.slice(-TAIL_CHARS);
  const firstSpace = tail.search(/\s/);
  if (firstSpace >= 0 && firstSpace < WORD_BOUNDARY_WINDOW) tail = tail.slice(firstSpace);

  return { title: cleanTitle, text: `${head.trim()}\n[…]\n${tail.trim()}`, truncated: true };
}

/**
 * Turns the model's answer into what we store: known codes only, values in range, lengths capped,
 * impossible dates and times dropped, duplicates removed. Returns null when there is no summary
 * (nothing worth showing).
 */
export function sanitizeAnalysis(raw: DocumentAnalysisModelOutput): DocumentAnalysisResult | null {
  const summary = cleanSummary(raw.summary);
  if (!summary) return null;
  const keyPoints = cleanKeyPoints(raw.keyPoints);

  const seen = new Set<string>();
  const extractedDates: ExtractedDate[] = [];
  for (const item of raw.extractedDates ?? []) {
    const date = normalizeDate(item.date);
    const label = cleanText(item.label, MAX_LABEL_CHARS);
    if (!date || !label) continue;
    const time = item.time ? normalizeTime(item.time) : null;
    const suggestedEventType = toEventType(item.suggestedEventType);
    // The same day can matter twice (a hearing and a filing deadline), not the same event.
    const key = `${date}|${time ?? ''}|${suggestedEventType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    extractedDates.push({ date, ...(time && { time }), label, suggestedEventType });
    if (extractedDates.length === MAX_DATES) break;
  }

  return {
    language: toLanguage(raw.language),
    category: toCategory(raw.category),
    categoryConfidence: toConfidence(raw.categoryConfidence),
    summary,
    keyPoints,
    extractedDates,
  };
}

export function cleanSummary(value: string): string {
  return cleanText(value, MAX_SUMMARY_CHARS);
}

export function cleanKeyPoints(values: string[] | null | undefined): string[] {
  return (values ?? [])
    .map((point) => cleanText(point, MAX_KEY_POINT_CHARS))
    .filter(Boolean)
    .slice(0, MAX_KEY_POINTS);
}

function cleanText(value: string | null | undefined, max: number): string {
  return (value ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, max).trim();
}

function toLanguage(value: string): DocumentLanguage {
  const code = value.trim().toLowerCase();
  if (code.startsWith('fr')) return 'fr';
  if (code.startsWith('ar')) return 'ar'; // "ar", "arabic"
  return 'other';
}

function toCategory(value: string): DocumentCategory {
  const code = value.trim().toUpperCase();
  return (DOCUMENT_CATEGORIES as readonly string[]).includes(code)
    ? (code as DocumentCategory)
    : 'OTHER';
}

function toEventType(value: string): SuggestedEventType {
  const code = value.trim().toUpperCase();
  return (SUGGESTED_EVENT_TYPES as readonly string[]).includes(code)
    ? (code as SuggestedEventType)
    : 'REMINDER';
}

/** 0–1, two decimals. A whole number up to 100 (92) is read as a percentage; 1.2 becomes 1. */
function toConfidence(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const percent = value > 1 && value <= 100 && Number.isInteger(value);
  const ratio = percent ? value / 100 : Math.min(value, 1);
  return Math.round(ratio * 100) / 100;
}

/** `YYYY-MM-DD` that exists in the calendar (no 30 February), between 1900 and 2100. */
function normalizeDate(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1900 || year > 2100) return null;
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const valid =
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day;
  return valid ? match[0] : null;
}

/** `HH:mm` (24 h); also accepts `9:30` and `10h00`. */
function normalizeTime(value: string): string | null {
  const match = /^(\d{1,2})\s*[:hH]\s*(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2])];
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
}
