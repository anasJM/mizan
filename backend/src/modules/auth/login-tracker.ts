/**
 * Who a login attempt is counted against for the 5-per-minute limit: the email.
 *
 * The IP can't be used: behind the Vercel rewrite, req.ip is the Vercel server
 * that forwarded the request, and it changes from one request to the next, so
 * an IP-based count never reaches the limit. Vercel's forwarded-IP headers can't
 * be trusted either, because anyone can call the Render URL directly and fake them.
 *
 * Keying on the email caps password guessing at 5 tries per minute per account,
 * whatever the source. Trade-off (accepted for the MVP): wrong passwords sent for
 * someone's email block that account's login for up to a minute.
 * Without a usable email (invalid body), the IP is the fallback.
 */
export function loginTracker(req: Record<string, unknown>): string {
  const body = req.body;
  const email =
    typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string'
      ? body.email.trim().toLowerCase()
      : '';
  if (email) return `email:${email}`;
  return `ip:${typeof req.ip === 'string' ? req.ip : 'unknown'}`;
}
