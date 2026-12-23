import { z } from 'zod';
import type { EventType } from '../calendar/events.types.js';
import type { CaseStatus, CaseType } from '../cases/cases.types.js';
import type { DocumentCategory, ExtractedDate } from '../documents/documents.types.js';

/**
 * Pure helpers of the case recommendations (chains/case-recommendations.chain.ts): how a case is
 * written for the model, and what is kept of its answer. Unit tests: case-recommendations.spec.ts.
 */

const suggestionList = (description: string) =>
  z
    .array(
      z.object({
        text: z.string().describe('La suggestion, en une ou deux phrases, en français'),
        documents: z
          .array(z.number())
          .default([])
          .describe('Numéros des documents sur lesquels elle repose ; liste vide si aucun'),
      }),
    )
    .default([])
    .describe(description);

/**
 * Loose on purpose, like documentAnalysisModelSchema: `sanitizeRecommendations` cleans it up.
 * `default([])` and not `nullish()`: the model then sees a plain "array" type. With "array or null"
 * it often sent the list as text (see tool-call-lists.ts).
 */
export const recommendationsModelSchema = z.object({
  nextSteps: suggestionList('Prochaines étapes à envisager, la plus urgente en premier'),
  missingDocuments: suggestionList('Pièces qui semblent manquer au dossier'),
  risks: suggestionList('Points de vigilance'),
});
export type RecommendationsModelOutput = z.infer<typeof recommendationsModelSchema>;

/** What the model is told about a case. Days are `YYYY-MM-DD`; event times are Morocco's (UTC). */
export type CaseForRecommendations = {
  title: string;
  type: CaseType;
  status: CaseStatus;
  clientName?: string;
  opposingParty?: string;
  court?: string;
  description?: string;
  deadlines: { title: string; dueDate: string; done: boolean }[];
  events: { title: string; type: EventType; start: Date; location?: string }[];
  /** Analysed documents, newest first. */
  documents: {
    id: string;
    title: string;
    category?: DocumentCategory;
    summary: string;
    keyPoints: string[];
    extractedDates: ExtractedDate[];
  }[];
  /** Titles of the documents without an analysis (in progress, failed, scans). */
  otherDocumentTitles: string[];
};

/** A suggestion, with the documents it is based on (their place in `FormattedCase.used`). */
export type Suggestion = { text: string; documentIndexes: number[] };
export type Recommendations = {
  nextSteps: Suggestion[];
  missingDocuments: Suggestion[];
  risks: Suggestion[];
};

export type FormattedCase = {
  text: string;
  /** The documents the model reads, in the prompt's order: number 1 is `used[0]`. */
  used: CaseForRecommendations['documents'];
  /** Analysed documents left out because there are too many (only their titles are given). */
  omittedCount: number;
};

export const MAX_DOCUMENTS = 20;
const MAX_SUMMARY_CHARS = 1_200;
const MAX_KEY_POINTS_CHARS = 800;
const MAX_DESCRIPTION_CHARS = 2_000;
const MAX_OTHER_TITLES = 40;
const MAX_PENDING_DEADLINES = 30;
const MAX_DONE_DEADLINES = 10;
const MAX_UPCOMING_EVENTS = 20;
const MAX_PAST_EVENTS = 10;

const MAX_SUGGESTIONS = 5;
const MAX_SUGGESTION_CHARS = 400;

const DAY_MS = 86_400_000;

const TYPE_LABELS: Record<CaseType, string> = {
  CIVIL: 'civil',
  COMMERCIAL: 'commercial',
  PENAL: 'pénal',
  FAMILY: 'famille',
  LABOR: 'social (droit du travail)',
  ADMINISTRATIVE: 'administratif',
  OTHER: 'autre',
};
const STATUS_LABELS: Record<CaseStatus, string> = {
  OPEN: 'ouvert',
  IN_PROGRESS: 'en cours',
  AWAITING_HEARING: "en attente d'audience",
  CLOSED: 'clôturé',
  ARCHIVED: 'archivé',
};
const EVENT_LABELS: Record<EventType, string> = {
  HEARING: 'Audience',
  MEETING: 'Rendez-vous',
  REMINDER: 'Rappel',
};
const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  CONTRACT: 'contrat',
  JUDGMENT: 'jugement ou décision',
  PETITION: 'requête ou assignation',
  SUMMONS: 'convocation',
  REPORT: 'procès-verbal ou rapport',
  CORRESPONDENCE: 'correspondance',
  ADMINISTRATIVE: 'pièce administrative',
  INVOICE: 'facture',
  OTHER: 'autre',
};

/**
 * The case as the model reads it. "en retard" and "dans 16 jours" are computed here: the model is
 * told never to calculate a date. `today` is `YYYY-MM-DD`.
 */
export function formatCase(kase: CaseForRecommendations, today: string): FormattedCase {
  // The newest ones, then written oldest first: the story of the case in order.
  const used = kase.documents.slice(0, MAX_DOCUMENTS).reverse();
  const omitted = kase.documents.slice(MAX_DOCUMENTS);

  const pending = kase.deadlines.filter((deadline) => !deadline.done);
  const done = kase.deadlines.filter((deadline) => deadline.done);
  const deadlines = [
    ...sortedBy(pending, (deadline) => deadline.dueDate)
      .slice(0, MAX_PENDING_DEADLINES)
      .map(({ title, dueDate }) => {
        return dueDate < today
          ? `- [À FAIRE, EN RETARD] ${clean(title)} : ${longDay(dueDate)} (en retard de ${countDays(dueDate, today)})`
          : `- [à faire] ${clean(title)} : ${dayWithDistance(dueDate, today)}`;
      }),
    ...sortedBy(done, (deadline) => deadline.dueDate)
      .slice(-MAX_DONE_DEADLINES)
      .map(({ title, dueDate }) => `- [fait] ${clean(title)} : ${longDay(dueDate)}`),
  ];

  const events = sortedBy(kase.events, (event) => event.start.toISOString());
  const isPast = (event: { start: Date }) => dayOf(event.start) < today;
  const eventLines = [
    ...events.filter(isPast).slice(-MAX_PAST_EVENTS),
    ...events.filter((event) => !isPast(event)).slice(0, MAX_UPCOMING_EVENTS),
  ].map((event) => {
    const state = isPast(event) ? 'terminé' : 'déjà planifié';
    const time = event.start.toISOString().slice(11, 16);
    const place = event.location ? `, ${clean(event.location)}` : '';
    const when = dayWithDistance(dayOf(event.start), today);
    return `- [${state}] ${EVENT_LABELS[event.type]} « ${clean(event.title)} » : ${when}, ${time}${place}`;
  });

  // A coming date the team hasn't written down anywhere: the most useful thing to point out, so it
  // is found here (by day) and not left to the model.
  const knownDays = new Set([
    ...kase.deadlines.map((deadline) => deadline.dueDate),
    ...kase.events.map((event) => dayOf(event.start)),
  ]);
  const isForgotten = ({ date, suggestedEventType }: ExtractedDate) =>
    date >= today && suggestedEventType !== 'REMINDER' && !knownDays.has(date);

  const documents = used.map((document, index) => {
    const points = clip(
      document.keyPoints.map((point) => `- ${clean(point)}`).join('\n'),
      MAX_KEY_POINTS_CHARS,
    );
    const dates = document.extractedDates.map((found) => {
      const time = found.time ? `, ${found.time}` : '';
      const forgotten = isForgotten(found) ? ' [PAS ENCORE AU CALENDRIER]' : '';
      return `- ${dayWithDistance(found.date, today)}${time} : ${clean(found.label)}${forgotten}`;
    });
    return [
      `<document numero="${index + 1}">`,
      `Titre : ${clean(document.title)}`,
      document.category && `Catégorie : ${CATEGORY_LABELS[document.category]}`,
      `Résumé : ${clip(clean(document.summary), MAX_SUMMARY_CHARS)}`,
      points && `Points clés :\n${points}`,
      dates.length > 0 && `Dates citées :\n${dates.join('\n')}`,
      '</document>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const otherTitles = [...omitted.map((document) => document.title), ...kase.otherDocumentTitles]
    .slice(0, MAX_OTHER_TITLES)
    .map((title) => `- ${clean(title)}`);

  const text = [
    [
      `Titre : ${clean(kase.title)}`,
      `Type : ${TYPE_LABELS[kase.type]}`,
      `Statut : ${STATUS_LABELS[kase.status]}`,
      `Notre client : ${clean(kase.clientName ?? '') || 'non précisé'}`,
      `Partie adverse : ${clean(kase.opposingParty ?? '') || 'non précisée'}`,
      `Juridiction : ${clean(kase.court ?? '') || 'non précisée'}`,
      kase.description && `Description : ${clip(clean(kase.description), MAX_DESCRIPTION_CHARS)}`,
    ]
      .filter(Boolean)
      .join('\n'),
    section('Échéances', deadlines),
    section('Agenda', eventLines),
    `Documents analysés :\n${documents.join('\n')}`,
    otherTitles.length > 0 &&
      `Autres documents présents dans le dossier, contenu non fourni :\n${otherTitles.join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { text, used, omittedCount: omitted.length };
}

/**
 * What we show of the model's answer: lengths and counts capped, duplicates and unknown document
 * numbers removed. Null when nothing is left.
 */
export function sanitizeRecommendations(
  raw: RecommendationsModelOutput,
  documentCount: number,
): Recommendations | null {
  const seen = new Set<string>();
  const cleanList = (items: RecommendationsModelOutput['nextSteps']): Suggestion[] => {
    const kept: Suggestion[] = [];
    for (const item of items) {
      const text = clip(plainText(item.text), MAX_SUGGESTION_CHARS);
      const key = text.toLowerCase();
      if (!text || seen.has(key)) continue;
      seen.add(key);
      const numbers = item.documents.filter(
        (number) => Number.isInteger(number) && number >= 1 && number <= documentCount,
      );
      kept.push({ text, documentIndexes: [...new Set(numbers)].map((number) => number - 1) });
      if (kept.length === MAX_SUGGESTIONS) break;
    }
    return kept;
  };

  const result = {
    nextSteps: cleanList(raw.nextSteps),
    missingDocuments: cleanList(raw.missingDocuments),
    risks: cleanList(raw.risks),
  };
  return Object.values(result).some((list) => list.length > 0) ? result : null;
}

/** Our own data tags, in any case: a text of the case can't close its block and add instructions. */
const DATA_TAG = /<\s*\/?\s*(?:dossier|document)\b[^>]*>/gi;

function clean(text: string): string {
  return text.replace(DATA_TAG, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Document numbers written in the sentence ("[2]", "(documents 1 et 3)"): they mean nothing on the
 * page, which shows links instead.
 */
const NUMBERS = '\\d{1,2}(?:\\s*(?:,|et)\\s*\\d{1,2})*';
const DOCUMENT_NUMBERS = new RegExp(
  `\\s*(?:\\[\\s*(?:documents?\\s*)?${NUMBERS}\\s*\\]|\\(\\s*(?:voir\\s+)?documents?\\s*(?:n°\\s*)?${NUMBERS}\\s*\\))`,
  'gi',
);

/** The page shows plain text: no document numbers, no Markdown bold. */
function plainText(text: string): string {
  return text.replace(DOCUMENT_NUMBERS, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

/** Cut between words, with "…". */
function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

function section(title: string, lines: string[]): string {
  return `${title} :${lines.length > 0 ? `\n${lines.join('\n')}` : ' aucune entrée'}`;
}

function sortedBy<T>(items: T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => key(a).localeCompare(key(b)));
}

/** The UTC day, which is Morocco's day too (see cases/deadline-dates.ts). */
function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const LONG_DAY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });

/** "2027-01-21" → "21 janvier 2027" */
function longDay(day: string): string {
  return LONG_DAY.format(new Date(`${day}T12:00:00Z`));
}

/**
 * "21 janvier 2027 (dans 29 jours)", "15 septembre 2026 (passé)". No number for the past: the backup
 * model turned "il y a 3247 jours" into a wrong length of service.
 */
function dayWithDistance(day: string, today: string): string {
  if (day < today) return `${longDay(day)} (passé)`;
  return `${longDay(day)} (${day === today ? "aujourd'hui" : `dans ${countDays(today, day)}`})`;
}

/** "1 jour", "16 jours" */
function countDays(from: string, to: string): string {
  const count = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
  return `${count} jour${count > 1 ? 's' : ''}`;
}
