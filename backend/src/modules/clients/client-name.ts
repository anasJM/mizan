import type { ClientType } from './clients.types.js';

type NameFields = {
  type: ClientType;
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
};

/** Company name for a company, "First Last" for a person. Used by clients and cases. */
export function clientDisplayName(client: NameFields): string {
  if (client.type === 'COMPANY' && client.companyName) return client.companyName;
  return [client.firstName, client.lastName].filter(Boolean).join(' ');
}
