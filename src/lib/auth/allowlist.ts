import { eq } from "drizzle-orm";
import { users } from "@/db/schema";
import type { DB } from "@/db/types";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function isAllowed(db: DB, email: string): Promise<boolean> {
  const e = normalizeEmail(email);
  if (!e) return false;
  const rows = await db.select({ id: users.id }).from(users).where(eq(users.email, e)).limit(1);
  return rows.length > 0;
}
