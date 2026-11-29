import { eq } from "drizzle-orm";
import { triage, triageHistory, type TriageStatus } from "@/db/schema";
import type { DB } from "@/db/types";

export async function updateTriage(
  db: DB,
  billId: string,
  patch: { status?: TriageStatus; hearingDate?: string | null; notes?: string },
  by: string,
): Promise<void> {
  const set: Partial<typeof triage.$inferInsert> = { updatedBy: by, updatedAt: new Date() };
  if (patch.status !== undefined) set.status = patch.status;
  if (patch.hearingDate !== undefined) set.hearingDate = patch.hearingDate;
  if (patch.notes !== undefined) set.notes = patch.notes;
  const [t] = await db.update(triage).set(set).where(eq(triage.billId, billId)).returning();
  if (!t) throw new Error(`No triage row for bill ${billId}`);
  await db.insert(triageHistory).values({ billId, status: t.status, hearingDate: t.hearingDate, notes: t.notes, changedBy: by });
}
