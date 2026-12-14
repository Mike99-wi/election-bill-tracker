import { eq, inArray } from "drizzle-orm";
import { bills } from "@/db/schema";
import type { DB } from "@/db/types";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";

/** Re-apply the current filter lists to stored bills. Bills that no longer match are hidden (not deleted) unless they have a hearing date. */
export async function rescanBills(db: DB): Promise<{ removed: number; kept: number }> {
  const terms = await loadFilterTerms(db);
  const rows = await db
    .select({ id: bills.id, title: bills.title, abstract: bills.abstract, matchedTerms: bills.matchedTerms, hearingDate: bills.hearingDate })
    .from(bills);
  const toRemove: string[] = [];
  let kept = 0;
  for (const r of rows) {
    // Subjects aren't stored per bill, so keep subject:* matches whose subject is still listed.
    const subjectTags = r.matchedTerms.filter(
      (t) => t.startsWith("subject:") && terms.subjects.some((s) => `subject:${s}`.toLowerCase() === t.toLowerCase()),
    );
    const matched = [...matchBill({ title: r.title, abstract: r.abstract, subjects: [] }, terms), ...subjectTags];
    if (matched.length === 0 && !r.hearingDate) {
      toRemove.push(r.id);
      continue;
    }
    kept++;
    const same = matched.length === r.matchedTerms.length && matched.every((t, i) => t === r.matchedTerms[i]);
    if (!same) await db.update(bills).set({ matchedTerms: matched }).where(eq(bills.id, r.id));
  }
  if (toRemove.length) await db.update(bills).set({ hidden: true }).where(inArray(bills.id, toRemove));
  return { removed: toRemove.length, kept };
}
