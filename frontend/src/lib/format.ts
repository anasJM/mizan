import { format, formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";

/** "18 déc. 2026" */
export function formatDate(value: string | Date): string {
  return format(new Date(value), "d MMM yyyy", { locale: fr });
}

/** "18 déc. 2026 à 14:05" (24 h) */
export function formatDateTime(value: string | Date): string {
  return format(new Date(value), "d MMM yyyy 'à' HH:mm", { locale: fr });
}

/** "il y a 2 heures" */
export function formatRelative(value: string | Date): string {
  return formatDistanceToNow(new Date(value), { addSuffix: true, locale: fr });
}
