import { and, count, eq, ne } from "drizzle-orm";
import { users } from "@/db/schema";
import type { DB } from "@/db/types";
import { normalizeEmail } from "@/lib/auth/allowlist";

type Role = "admin" | "member";

export async function addUser(db: DB, u: { email: string; name: string; role: Role }) {
  const email = normalizeEmail(u.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  await db.insert(users).values({ email, name: u.name.trim() || null, role: u.role }).onConflictDoNothing();
}

async function assertNotLastAdmin(db: DB, email: string) {
  const [{ others }] = await db
    .select({ others: count() })
    .from(users)
    .where(and(eq(users.role, "admin"), ne(users.email, email)));
  const [target] = await db.select({ role: users.role }).from(users).where(eq(users.email, email));
  if (target?.role === "admin" && others === 0) throw new Error("You can't remove the last admin.");
}

export async function removeUser(db: DB, email: string) {
  const e = normalizeEmail(email);
  await assertNotLastAdmin(db, e);
  await db.delete(users).where(eq(users.email, e));
}

export async function setRole(db: DB, email: string, role: Role) {
  const e = normalizeEmail(email);
  if (role === "member") await assertNotLastAdmin(db, e);
  await db.update(users).set({ role }).where(eq(users.email, e));
}

export async function setDigestOptIn(db: DB, email: string, on: boolean) {
  await db.update(users).set({ digestOptIn: on }).where(eq(users.email, normalizeEmail(email)));
}
