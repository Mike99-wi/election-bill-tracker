import { eq, inArray } from "drizzle-orm";
import { bills, triage } from "@/db/schema";
import type { DB } from "@/db/types";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";

/** Re-apply the current filter lists to stored bills. Untriaged bills that no longer match are removed. */
export async function rescanBills(db: DB): Promise<{ removed: number; kept: number }> {
  const terms = await loadFilterTerms(db);
  const rows = await db
    .select({ id: bills.id, title: bills.title, abstract: bills.abstract, matchedTerms: bills.matchedTerms, status: triage.status })
    .from(bills)
    .leftJoin(triage, eq(triage.billId, bills.id));
  const toRemove: string[] = [];
  let kept = 0;
  for (const r of rows) {
    // Subjects aren't stored, so keep any subject:* matches the bill already had.
    const subjectTags = r.matchedTerms.filter(
      (t) => t.startsWith("subject:") && terms.subjects.some((s) => `subject:${s}`.toLowerCase() === t.toLowerCase()),
    );
    const matched = [...matchBill({ title: r.title, abstract: r.abstract, subjects: [] }, terms), ...subjectTags];
    if (matched.length === 0 && (r.status ?? "New") === "New") {
      toRemove.push(r.id);
      continue;
    }
    kept++;
    await db.update(bills).set({ matchedTerms: matched }).where(eq(bills.id, r.id));
  }
  if (toRemove.length) await db.delete(bills).where(inArray(bills.id, toRemove));
  return { removed: toRemove.length, kept };
}
