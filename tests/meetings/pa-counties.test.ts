import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import { dropDuplicateBoardMeetings } from "@/lib/meetings/query";
import { STARTING_SOURCES } from "@/lib/meetings/sources";
import { createTestDb } from "../helpers/testDb";

const src = (name: string, kind: string) => ({ state: "Pennsylvania", name, kind });

describe("Pennsylvania county pages", () => {
  it("lists each new county page once, boards of elections as election, commissioners as county boards", () => {
    const pa = STARTING_SOURCES.filter((s) => s.state === "Pennsylvania");
    expect(new Set(pa.map((s) => s.url)).size).toBe(pa.length);
    expect(pa.find((s) => s.name === "Lancaster County Board of Elections")?.kind).toBe("election");
    expect(pa.find((s) => s.name === "Allegheny County Council")?.kind).toBe("general");
    expect(pa.find((s) => s.name === "Bucks County Commissioners")?.url).toContain("Meeting-Agendas-Minutes-Videos-Portal");
  });

  it("migration 0019 adds the 20 pages once, even if run twice", async () => {
    const db = await createTestDb();
    const file = readFileSync("drizzle/0019_pennsylvania_counties.sql", "utf8");
    for (let i = 0; i < 2; i++) for (const stmt of file.split("--> statement-breakpoint")) await db.execute(sql.raw(stmt));
    const rows = await db.execute(sql`select count(*)::int as n from meeting_sources`);
    expect((rows as unknown as { rows: { n: number }[] }).rows[0].n).toBe(20);
  });

  it("drops a commissioners' copy of a board of elections meeting the board's own page already lists", () => {
    const rows = [
      { date: "2027-01-06", title: "Board of Elections Meeting", source: src("York County Board of Elections", "election") },
      { date: "2027-01-06", title: "Board of Elections Meeting", source: src("York County Commissioners and Board of Elections", "general") },
      { date: "2027-01-06", title: "Commissioners' Meeting", source: src("York County Commissioners and Board of Elections", "general") },
      { date: "2027-01-07", title: "Election Board Meeting", source: src("York County Commissioners and Board of Elections", "general") },
      { date: "2027-01-06", title: "Board of Elections Meeting", source: src("Dauphin County Commissioners", "general") },
    ];
    const kept = dropDuplicateBoardMeetings(rows);
    expect(kept).toHaveLength(4);
    expect(kept.filter((r) => r.source.kind === "general" && r.date === "2027-01-06" && r.source.name.startsWith("York"))).toEqual([rows[2]]);
  });
});
