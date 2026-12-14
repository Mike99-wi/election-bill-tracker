import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { filterTerms } from "@/db/schema";
import { seedIfEmpty, STARTING_INCLUDE_TERMS } from "@/db/seed";

describe("seedIfEmpty", () => {
  it("adds starting terms once and never re-adds deleted ones", async () => {
    const db = await createTestDb();
    expect(await seedIfEmpty(db)).toBe(true);
    const n = (await db.select().from(filterTerms)).length;
    expect(n).toBeGreaterThan(STARTING_INCLUDE_TERMS.length);
    await db.delete(filterTerms).where(eq(filterTerms.term, "recount"));
    expect(await seedIfEmpty(db)).toBe(false);
    expect((await db.select().from(filterTerms)).length).toBe(n - 1);
  });
});

import { meetingSources } from "@/db/schema";
import { seedMeetingSourcesIfEmpty } from "@/db/seed";
import { STARTING_SOURCES } from "@/lib/meetings/sources";

describe("seedMeetingSourcesIfEmpty", () => {
  it("adds the 51 starting sources (47 state and local, 4 federal) once", async () => {
    const db = await createTestDb();
    expect(STARTING_SOURCES).toHaveLength(51);
    expect(new Set(STARTING_SOURCES.map((s) => s.url)).size).toBe(51);
    expect(await seedMeetingSourcesIfEmpty(db)).toBe(true);
    await db.delete(meetingSources).where(eq(meetingSources.name, "Bucks County Board of Elections"));
    expect(await seedMeetingSourcesIfEmpty(db)).toBe(false);
    expect((await db.select().from(meetingSources)).length).toBe(50);
  });
});

import { currentSessionStart } from "@/lib/bills/query";
describe("currentSessionStart", () => {
  it("is Nov 1 before the odd year", () => {
    expect(currentSessionStart(new Date("2026-12-14T12:00:00Z"))).toBe("2026-11-01");
    expect(currentSessionStart(new Date("2027-06-01T12:00:00Z"))).toBe("2026-11-01");
    expect(currentSessionStart(new Date("2028-10-15T12:00:00Z"))).toBe("2026-11-01");
    expect(currentSessionStart(new Date("2028-11-02T12:00:00Z"))).toBe("2028-11-01");
  });
});
