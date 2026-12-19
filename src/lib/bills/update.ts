import { eq } from "drizzle-orm";
import { bills } from "@/db/schema";
import type { DB } from "@/db/types";

async function update(db: DB, id: string, set: Partial<typeof bills.$inferInsert>) {
  const rows = await db.update(bills).set(set).where(eq(bills.id, id)).returning({ id: bills.id });
  if (rows.length === 0) throw new Error("That bill is no longer on the site.");
}

export async function setHearingDate(db: DB, id: string, date: string | null) {
  if (date !== null && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Hearing date must be a date.");
  await update(db, id, { hearingDate: date });
}

export async function setHidden(db: DB, id: string, hidden: boolean) {
  await update(db, id, { hidden });
}

export async function setFavorite(db: DB, id: string, favorite: boolean) {
  await update(db, id, { favorite });
}
