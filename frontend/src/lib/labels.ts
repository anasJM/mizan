import type {
  ActivityAction,
  CaseStatus,
  CaseType,
  ClientStatus,
  ClientType,
  DocumentCategory,
  DocumentLanguage,
  EventType,
  ProcessingStatus,
  Role,
  SuggestedEventType,
} from "@/lib/types";

/** French labels for enum values coming from the API. */
export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: "Administrateur",
  LAWYER: "Avocat",
  ASSISTANT: "Assistant",
};

export const ROLES: Role[] = ["ADMIN", "LAWYER", "ASSISTANT"];

export const CLIENT_TYPE_LABELS: Record<ClientType, string> = {
  PERSON: "Personne physique",
  COMPANY: "Personne morale",
};

export const CLIENT_TYPES: ClientType[] = ["PERSON", "COMPANY"];

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  ACTIVE: "Actif",
  ARCHIVED: "Archivé",
};

/** Field names sent by the API in history entries ("Champs modifiés : …"). */
export const CLIENT_FIELD_LABELS: Record<string, string> = {
  type: "Type",
  firstName: "Prénom",
  lastName: "Nom",
  companyName: "Raison sociale",
  cin: "CIN",
  ice: "ICE",
  email: "Email",
  phone: "Téléphone",
  address: "Adresse",
  city: "Ville",
  notes: "Notes",
};

export const ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  CREATED: "Client créé",
  UPDATED: "Informations modifiées",
  ARCHIVED: "Client archivé",
  UNARCHIVED: "Client restauré",
  STATUS_CHANGED: "Statut modifié",
  CASE_OPENED: "Dossier ouvert",
  DOCUMENT_ADDED: "Document ajouté",
  DELETED: "Supprimé",
};

/** Titles of history entries about a document. */
export const DOCUMENT_ACTIVITY_LABELS: Partial<Record<ActivityAction, string>> = {
  DOCUMENT_ADDED: "Document ajouté",
  DELETED: "Document supprimé",
};

/** Titles of history entries about a hearing, meeting or reminder of a case. */
export const EVENT_ACTIVITY_LABELS: Partial<Record<ActivityAction, string>> = {
  CREATED: "Événement ajouté au calendrier",
  UPDATED: "Événement modifié",
  DELETED: "Événement supprimé",
};

export const EVENT_FIELD_LABELS: Record<string, string> = {
  title: "Titre",
  type: "Type",
  start: "Début",
  end: "Fin",
  location: "Lieu",
  participants: "Participants",
  reminderMinutesBefore: "Rappel",
};

/** Titles of history entries about a case (the client's labels above are for the client itself). */
export const CASE_ACTIVITY_LABELS: Partial<Record<ActivityAction, string>> = {
  CASE_OPENED: "Dossier ouvert",
  UPDATED: "Dossier modifié",
  STATUS_CHANGED: "Statut du dossier modifié",
  ARCHIVED: "Dossier archivé",
  UNARCHIVED: "Dossier restauré",
};

/** Case fields as named in the history ("Champs modifiés : …"). */
export const CASE_FIELD_LABELS: Record<string, string> = {
  title: "Intitulé",
  type: "Type",
  description: "Description",
  court: "Juridiction",
  opposingParty: "Partie adverse",
  assignedLawyers: "Avocats",
  assignedAssistants: "Assistants",
};

export const CASE_TYPE_LABELS: Record<CaseType, string> = {
  CIVIL: "Civil",
  COMMERCIAL: "Commercial",
  PENAL: "Pénal",
  FAMILY: "Famille",
  LABOR: "Social",
  ADMINISTRATIVE: "Administratif",
  OTHER: "Autre",
};

export const CASE_TYPES: CaseType[] = [
  "CIVIL",
  "COMMERCIAL",
  "PENAL",
  "FAMILY",
  "LABOR",
  "ADMINISTRATIVE",
  "OTHER",
];

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  OPEN: "Ouvert",
  IN_PROGRESS: "En cours",
  AWAITING_HEARING: "En attente d'audience",
  CLOSED: "Clôturé",
  ARCHIVED: "Archivé",
};

export const CASE_STATUSES: CaseStatus[] = ["OPEN", "IN_PROGRESS", "AWAITING_HEARING", "CLOSED", "ARCHIVED"];

/** Statuses picked in the status menu; "Archivé" goes through the archive button. */
export const SETTABLE_CASE_STATUSES: CaseStatus[] = ["OPEN", "IN_PROGRESS", "AWAITING_HEARING", "CLOSED"];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  CONTRACT: "Contrat",
  JUDGMENT: "Jugement / Décision",
  PETITION: "Requête / Assignation",
  SUMMONS: "Convocation",
  REPORT: "Procès-verbal",
  CORRESPONDENCE: "Correspondance",
  ADMINISTRATIVE: "Pièce administrative",
  INVOICE: "Facture",
  OTHER: "Autre",
};

export const DOCUMENT_CATEGORIES = Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[];

export const PROCESSING_STATUS_LABELS: Record<ProcessingStatus, string> = {
  UPLOADED: "Téléversé",
  PROCESSING: "Analyse en cours",
  READY: "Analysé",
  FAILED: "Échec",
};

export const PROCESSING_STATUSES = Object.keys(PROCESSING_STATUS_LABELS) as ProcessingStatus[];

export const LANGUAGE_LABELS: Record<DocumentLanguage, string> = {
  fr: "Français",
  ar: "Arabe",
  other: "Autre langue",
};

/** What an extracted date could become in the calendar. */
export const EVENT_TYPE_LABELS: Record<SuggestedEventType, string> = {
  HEARING: "Audience",
  MEETING: "Rendez-vous",
  DEADLINE: "Échéance",
  REMINDER: "Date utile",
};

export const EVENT_TYPES: EventType[] = ["HEARING", "MEETING", "REMINDER"];

/** What the calendar shows; DEADLINE is a case's deadline, not an event type. */
export const CALENDAR_TYPE_LABELS: Record<EventType | "DEADLINE", string> = {
  HEARING: "Audience",
  MEETING: "Rendez-vous",
  REMINDER: "Rappel",
  DEADLINE: "Échéance",
};

/** 1440 → "1 jour avant" */
export function reminderLabel(minutes: number): string {
  if (minutes === 0) return "À l'heure de l'événement";
  const [count, unit] =
    minutes % 1440 === 0
      ? [minutes / 1440, "jour"]
      : minutes % 60 === 0
        ? [minutes / 60, "heure"]
        : [minutes, "minute"];
  return `${count} ${unit}${count > 1 ? "s" : ""} avant`;
}
