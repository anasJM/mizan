/** Morocco's numbers: 0, +212, 00212 or 212, then nine digits. "+212 (0)6…" is common too. */
const MOROCCAN = /^(?:(?:\+|00)?2120?|0)([5-8])(\d{2})(\d{2})(\d{2})(\d{2})$/;

/** "0612345678" → "+212 6 12 34 56 78". Any other number (abroad, incomplete) stays as typed. */
export function formatPhone(phone: string): string {
  const groups = MOROCCAN.exec(phone.replace(/[\s().-]/g, ""));
  return groups ? ["+212", ...groups.slice(1)].join(" ") : phone.trim();
}
