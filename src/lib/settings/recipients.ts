import { eq } from "drizzle-orm";
import { digestRecipients } from "@/db/schema";
import type { DB } from "@/db/types";

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export async function addRecipient(db: DB, email: string) {
  const e = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("Enter a valid email address.");
  await db.insert(digestRecipients).values({ email: e }).onConflictDoNothing();
}

export async function removeRecipient(db: DB, email: string) {
  await db.delete(digestRecipients).where(eq(digestRecipients.email, normalizeEmail(email)));
}
