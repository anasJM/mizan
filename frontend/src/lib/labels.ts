import type { ActivityAction, ClientStatus, ClientType, Role } from "@/lib/types";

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
};
