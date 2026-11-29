import { count } from "drizzle-orm";
import { filterTerms } from "./schema";
import type { DB } from "./types";

export const STARTING_INCLUDE_TERMS = [
  "election", "voter", "voting", "ballot", "absentee", "mail-in", "early voting",
  "polling place", "poll worker", "canvass", "recount", "certification of results",
  "election official", "county clerk", "secretary of state", "voter registration",
  "voter id", "redistricting", "apportionment", "campaign finance", "primary election",
  "runoff", "ranked choice", "voting machine", "voting system", "tabulator",
];
export const STARTING_EXCLUDE_TERMS = ["election of directors", "elect to receive"];
export const STARTING_SUBJECTS = ["Elections"];

/** Adds the starting keyword lists only if there are no terms yet, so edits made in Settings stick. */
export async function seedIfEmpty(db: DB): Promise<boolean> {
  const [{ n }] = await db.select({ n: count() }).from(filterTerms);
  if (n > 0) return false;
  await db.insert(filterTerms).values([
    ...STARTING_INCLUDE_TERMS.map((term) => ({ term, type: "include" as const, addedBy: "seed" })),
    ...STARTING_EXCLUDE_TERMS.map((term) => ({ term, type: "exclude" as const, addedBy: "seed" })),
    ...STARTING_SUBJECTS.map((term) => ({ term, type: "subject" as const, addedBy: "seed" })),
  ]);
  return true;
}
