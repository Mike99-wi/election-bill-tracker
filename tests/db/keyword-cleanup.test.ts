import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { filterTerms } from "@/db/schema";
import { seedIfEmpty, STARTING_INCLUDE_TERMS, STARTING_EXCLUDE_TERMS } from "@/db/seed";
import { matchBill } from "@/lib/filter/match";

const NOISY = ["secretary of state", "county clerk", "apportionment", "runoff", "voting"];
const OLD_INCLUDE = [...STARTING_INCLUDE_TERMS.filter((t) => t !== "runoff election" && !t.includes("by mail") && t !== "voting rights"), ...NOISY];

const migrationSql = () => {
  const dir = path.resolve(__dirname, "../../drizzle");
  const file = fs.readdirSync(dir).find((f) => f.startsWith("0002_"))!;
  return fs.readFileSync(path.join(dir, file), "utf8");
};

describe("keyword cleanup", () => {
  it("new databases start without the noisy terms", async () => {
    const db = await createTestDb();
    await seedIfEmpty(db);
    const terms = (await db.select().from(filterTerms)).map((t) => t.term);
    for (const t of NOISY) expect(terms).not.toContain(t);
    expect(terms).toContain("runoff election");
    expect(terms).toContain("election to receive");
  });

  it("the one-time update fixes a database seeded with the old list and leaves team-added terms alone", async () => {
    const db = await createTestDb();
    await db.delete(filterTerms);
    await db.insert(filterTerms).values([
      ...OLD_INCLUDE.map((term) => ({ term, type: "include" as const, addedBy: "seed" })),
      { term: "drop box", type: "include" as const, addedBy: "admin" },
      { term: "election of directors", type: "exclude" as const, addedBy: "seed" },
    ]);
    for (const stmt of migrationSql().split("--> statement-breakpoint")) await db.execute(sql.raw(stmt));
    const rows = await db.select().from(filterTerms);
    const include = rows.filter((r) => r.type === "include").map((r) => r.term);
    const exclude = rows.filter((r) => r.type === "exclude").map((r) => r.term);
    for (const t of NOISY) expect(include).not.toContain(t);
    expect(include).toContain("drop box");
    expect(include).toContain("runoff election");
    for (const t of STARTING_EXCLUDE_TERMS) expect(exclude).toContain(t);
  });

  it("the starting lists keep election bills and drop the look-alikes", () => {
    const terms = { include: STARTING_INCLUDE_TERMS, exclude: STARTING_EXCLUDE_TERMS, subjects: [] };
    const m = (title: string) => matchBill({ title, abstract: null, subjects: [] }, terms);
    for (const t of [
      "Relating to stormwater runoff management",
      "Secretary of State; business entity filings",
      "County clerk recording fees",
      "Apportionment of sales tax revenue",
      "Voting members of the water district board",
      "Allows an employee to make an election to receive a lump sum",
      "Election of directors for cooperatives",
    ]) expect(m(t), t).toEqual([]);
    for (const t of [
      "Runoff elections; dates",
      "Voter registration; automatic",
      "Mail-in ballot deadlines",
      "Early voting hours",
      "Voting rights act",
      "Election administration; poll workers",
      "Redistricting commission",
      "Campaign finance disclosure",
    ]) expect(m(t).length, t).toBeGreaterThan(0);
  });
});
