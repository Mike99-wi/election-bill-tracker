import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "admin_session";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Constant-time password check. Never matches when no password is configured. */
export function passwordMatches(given: string, configured: string | undefined): boolean {
  if (!configured || !given) return false;
  return timingSafeEqual(digest(given), digest(configured));
}

/** Cookie value proving the admin password was entered. Changing the password invalidates it. */
export function adminToken(password: string): string {
  return createHmac("sha256", password).update("bill-tracker-admin-v1").digest("hex");
}

export function isValidAdminToken(token: string | undefined, configured: string | undefined): boolean {
  if (!configured || !token) return false;
  const expected = Buffer.from(adminToken(configured));
  const got = Buffer.from(token);
  return got.length === expected.length && timingSafeEqual(got, expected);
}
