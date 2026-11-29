import { getDb } from "./client";
import { filterTerms } from "./schema";

export const STARTING_INCLUDE_TERMS = [
  "election", "voter", "voting", "ballot", "absentee", "mail-in", "early voting",
  "polling place", "poll worker", "canvass", "recount", "certification of results",
  "election official", "county clerk", "secretary of state", "voter registration",
  "voter id", "redistricting", "apportionment", "campaign finance", "primary election",
  "runoff", "ranked choice", "voting machine", "voting system", "tabulator",
];
export const STARTING_EXCLUDE_TERMS = ["election of directors", "elect to receive"];
export const STARTING_SUBJECTS = ["Elections"];

async function main() {
  const db = getDb();
  const rows = [
    ...STARTING_INCLUDE_TERMS.map((term) => ({ term, type: "include" as const, addedBy: "seed" })),
    ...STARTING_EXCLUDE_TERMS.map((term) => ({ term, type: "exclude" as const, addedBy: "seed" })),
    ...STARTING_SUBJECTS.map((term) => ({ term, type: "subject" as const, addedBy: "seed" })),
  ];
  await db.insert(filterTerms).values(rows).onConflictDoNothing();
  console.log(`Seeded ${rows.length} filter terms.`);
}

if (process.argv[1]?.endsWith("seed.ts")) main().then(() => process.exit(0));
