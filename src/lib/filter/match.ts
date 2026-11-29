import { filterTerms } from "@/db/schema";
import type { DB } from "@/db/types";
import type { NormalizedBill } from "@/lib/openstates/types";

export type FilterTerms = { include: string[]; exclude: string[]; subjects: string[] };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Spaces and hyphens in a term match any run of spaces/hyphens. */
const phrasePattern = (term: string) =>
  term
    .trim()
    .toLowerCase()
    .split(/[\s-]+/)
    .map(escape)
    .join("[\\s-]+");

export function termRegex(term: string): RegExp {
  return new RegExp(`(?<![a-z0-9])${phrasePattern(term)}(?:s)?(?![a-z0-9])`, "i");
}

export function matchBill(
  bill: Pick<NormalizedBill, "title" | "abstract" | "subjects">,
  terms: FilterTerms,
): string[] {
  let haystack = `${bill.title} ${bill.abstract ?? ""}`.toLowerCase();
  for (const ex of terms.exclude) {
    haystack = haystack.replace(new RegExp(phrasePattern(ex), "gi"), " ");
  }
  const matched: string[] = [];
  for (const term of terms.include) {
    if (termRegex(term).test(haystack) && !matched.includes(term)) matched.push(term);
  }
  const billSubjects = new Set(bill.subjects.map((s) => s.toLowerCase()));
  for (const s of terms.subjects) {
    const tag = `subject:${s}`;
    if (billSubjects.has(s.toLowerCase()) && !matched.includes(tag)) matched.push(tag);
  }
  return matched;
}

export async function loadFilterTerms(db: DB): Promise<FilterTerms> {
  const rows = await db.select().from(filterTerms).orderBy(filterTerms.id);
  const pick = (t: string) => rows.filter((r) => r.type === t).map((r) => r.term);
  return { include: pick("include"), exclude: pick("exclude"), subjects: pick("subject") };
}
