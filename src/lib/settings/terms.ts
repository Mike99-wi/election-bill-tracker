import { eq } from "drizzle-orm";
import { filterTerms } from "@/db/schema";
import type { DB } from "@/db/types";

export type TermType = "include" | "exclude" | "subject" | "priority";

export async function addTerm(db: DB, term: string, type: TermType, by: string) {
  const cleaned = type === "subject" ? term.trim() : term.trim().toLowerCase();
  if (!cleaned) return;
  await db.insert(filterTerms).values({ term: cleaned, type, addedBy: by }).onConflictDoNothing();
}

export async function removeTerm(db: DB, id: number) {
  await db.delete(filterTerms).where(eq(filterTerms.id, id));
}
