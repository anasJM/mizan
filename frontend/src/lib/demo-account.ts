import type { User } from "@/lib/types";

/**
 * Optional public demo account, offered to every visitor on the login page. NEXT_PUBLIC_ values end up
 * in the browser code, so only an account meant to be public goes here. Both unset (the default) = no
 * demo.
 */
const EMAIL = process.env.NEXT_PUBLIC_DEMO_EMAIL;
const PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD;

export const DEMO_ACCOUNT = EMAIL && PASSWORD ? { email: EMAIL, password: PASSWORD } : null;

/** Signed in with the account shared by all visitors: warned before sending a file. */
export function isDemoAccount(user: User): boolean {
  return DEMO_ACCOUNT !== null && user.email.toLowerCase() === DEMO_ACCOUNT.email.toLowerCase();
}
