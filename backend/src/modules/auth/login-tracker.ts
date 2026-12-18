/**
 * Who a login attempt is counted against for the 5-per-minute limit: IP + email.
 *
 * Behind the Vercel rewrite, req.ip is Vercel's server IP, the same for every
 * visitor. Keying on the IP alone would make all users share one limit. Adding
 * the email still caps password guessing at 5 tries per minute per account,
 * and users no longer block each other.
 */
export function loginTracker(req: Record<string, unknown>): string {
  const ip = typeof req.ip === 'string' ? req.ip : 'unknown';
  const body = req.body;
  const email =
    typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : '';
  return email ? `${ip}:${email}` : ip;
}
