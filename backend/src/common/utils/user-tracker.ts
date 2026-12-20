/**
 * Rate-limit key for signed-in routes (AI endpoints): the user id.
 *
 * The IP can't be used: behind the Vercel rewrite, req.ip is a Vercel server that changes from one
 * request to the next (see auth/login-tracker.ts). Route-level guards run after the global auth
 * guard, and @nestjs/authentication mirrors the user on `req.user`, so the user is known here.
 */
export function userTracker(req: Record<string, unknown>): string {
  const user = req.user;
  if (typeof user === 'object' && user !== null && 'id' in user && typeof user.id === 'string') {
    return `user:${user.id}`;
  }
  return `ip:${typeof req.ip === 'string' ? req.ip : 'unknown'}`;
}
