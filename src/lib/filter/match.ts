import { eq } from "drizzle-orm";
import { filterTerms } from "@/db/schema";
import type { DB } from "@/db/types";
import type { NormalizedBill } from "@/lib/openstates/types";

export type FilterTerms = { include: string[]; exclude: string[]; subjects: string[]; priority?: string[] };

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
  const priority = pick("priority");
  // Priority topics are tracked too, even if they aren't also on the keyword list.
  return { include: [...new Set([...pick("include"), ...priority])], exclude: pick("exclude"), subjects: pick("subject"), priority };
}

/** Whether a bill is on a priority topic (shown first on the Bills list). */
export function isPriorityBill(bill: { title: string; abstract: string | null }, priority: string[]): boolean {
  return priority.some((t) => termRegex(t).test(bill.title) || termRegex(t).test(bill.abstract ?? ""));
}

/** The same test as isPriorityBill, as a Postgres regular expression for sorting. Null when there are no terms. */
export function priorityPgPattern(priority: string[]): string | null {
  const parts = priority.map((t) => t.trim().toLowerCase()).filter(Boolean).map((t) => t.split(/[\s-]+/).map(escape).join("[[:space:]-]+"));
  return parts.length ? `\\m(${parts.join("|")})` : null;
}

export async function loadPriorityTerms(db: DB): Promise<string[]> {
  const rows = await db.select({ term: filterTerms.term }).from(filterTerms).where(eq(filterTerms.type, "priority"));
  return rows.map((r) => r.term);
}
