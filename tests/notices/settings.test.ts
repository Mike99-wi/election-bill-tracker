import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { noticeSources } from "@/db/schema";
import { addNoticeSource } from "@/lib/settings/sources";
import { seedNoticeSourcesIfEmpty } from "@/db/seed";

describe("notice pages", () => {
  it("adds a page, keeping {year} in the address, and rejects bad input", async () => {
    const db = await createTestDb();
    await addNoticeSource(db, { state: "Arizona", name: " AZ log ", url: "https://x.gov/{year}/log.html" });
    const [row] = await db.select().from(noticeSources);
    expect([row.name, row.url]).toEqual(["AZ log", "https://x.gov/{year}/log.html"]);
    await expect(addNoticeSource(db, { state: "Atlantis", name: "x", url: "https://x.gov" })).rejects.toThrow(/state/);
    await expect(addNoticeSource(db, { state: "Iowa", name: "x", url: "not a url" })).rejects.toThrow(/https/);
  });

  it("seeds the starting pages once", async () => {
    const db = await createTestDb();
    expect(await seedNoticeSourcesIfEmpty(db)).toBe(true);
    expect(await seedNoticeSourcesIfEmpty(db)).toBe(false);
    expect((await db.select().from(noticeSources)).length).toBe(13);
  });
});
