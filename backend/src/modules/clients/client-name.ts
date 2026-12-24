import type { Expression } from 'mongoose';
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

/** The same name computed by MongoDB, to sort on it. `path`: where the client is (`'client.'`). */
export function clientNameExpression(path = ''): Expression {
  const text = (name: string) => ({ $ifNull: [`$${path}${name}`, ''] });
  return {
    $cond: [
      { $and: [{ $eq: [`$${path}type`, 'COMPANY'] }, { $ne: [text('companyName'), ''] }] },
      text('companyName'),
      { $trim: { input: { $concat: [text('firstName'), ' ', text('lastName')] } } },
    ],
  };
}
