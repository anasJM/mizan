/** Name of the httpOnly cookie holding the JWT. The frontend proxy checks it too. */
export const AUTH_COOKIE = 'mizan_token';

/** Cookie and token lifetime (1 day for the MVP; no refresh tokens). */
export const AUTH_TTL_MS = 24 * 60 * 60 * 1000;

export type JwtPayload = { sub: string };
