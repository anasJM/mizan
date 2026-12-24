import path from "node:path";

/** One Playwright project per role. */
export const ROLES = ["admin", "lawyer", "assistant"] as const;
export type E2eRole = (typeof ROLES)[number];

/** Same accounts as VOLUME_USERS in backend/src/seed/volume-data.ts. */
export const EMAILS = {
  admin: "e2e-admin@mizan.test",
  lawyer: "e2e-avocat@mizan.test",
  otherLawyer: "e2e-avocat-2@mizan.test",
  assistant: "e2e-assistant@mizan.test",
} as const;
export type E2eAccount = keyof typeof EMAILS;

/** The signed-in browser state of an account (git-ignored: it holds a session cookie). */
export function authFile(account: E2eAccount): string {
  return path.join(__dirname, ".auth", `${account}.json`);
}

/** From backend/.env, where `npm run seed:volume` reads it too. */
export function e2ePassword(): string {
  if (!process.env.E2E_PASSWORD) {
    try {
      process.loadEnvFile(path.join(__dirname, "..", "..", "backend", ".env"));
    } catch {
      // No file: the message below says what to do.
    }
  }
  const password = process.env.E2E_PASSWORD;
  if (!password) throw new Error("Set E2E_PASSWORD in backend/.env, then run `npm run seed:volume` in backend/");
  return password;
}
