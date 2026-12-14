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

/**
 * One-word terms so common that a summary uses them in passing ("approved by the voters at the 2020 general
 * election", "subject to approval of the qualified voters"). These count only in a bill's title; specific terms
 * like "absentee" or "voter registration" still count in the summary too.
 */
export const TITLE_ONLY_TERMS = new Set(["election", "elections", "elect", "elector", "electors", "voter", "voters", "vote", "votes", "voting", "ballot", "ballots"]);
const titleOnly = (term: string) => TITLE_ONLY_TERMS.has(term.trim().toLowerCase());

export function matchBill(
  bill: Pick<NormalizedBill, "title" | "abstract" | "subjects">,
  terms: FilterTerms,
): string[] {
  const strip = (text: string) => {
    let t = text.toLowerCase();
    for (const ex of terms.exclude) t = t.replace(new RegExp(phrasePattern(ex), "gi"), " ");
    return t;
  };
  const title = strip(bill.title);
  const summary = strip(bill.abstract ?? "");
  const matched: string[] = [];
  for (const term of terms.include) {
    const re = termRegex(term);
    const hit = re.test(title) || (!titleOnly(term) && re.test(summary));
    if (hit && !matched.includes(term)) matched.push(term);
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
