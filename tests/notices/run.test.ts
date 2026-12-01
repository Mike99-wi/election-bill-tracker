import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { noticeSources, notices } from "@/db/schema";
import { runNoticesCheck } from "@/lib/notices/run";
import type { ExtractedNotice } from "@/lib/notices/firecrawl";

const NOW = new Date("2026-12-01T20:00:00Z");
const DAY = 86_400_000;
const n = (title: string, extra: Partial<ExtractedNotice> = {}): ExtractedNotice => ({
  title, agency: null, noticeType: null, summary: null, publishedDate: null, commentDeadline: null, hearingDate: null, url: null, ...extra,
});

describe("runNoticesCheck", () => {
  it("checks due pages, saves notices, updates instead of duplicating, and records the check", async () => {
    const db = await createTestDb();
    const [s, recent] = await db
      .insert(noticeSources)
      .values([
        { state: "Iowa", name: "Iowa notices", url: "https://a.gov" },
        { state: "Ohio", name: "Ohio register", url: "https://b.gov", lastCheckedAt: new Date(NOW.getTime() - 2 * DAY) },
      ])
      .returning();
    const seen: string[] = [];
    await runNoticesCheck({
      db, now: () => NOW,
      extract: async (src) => (seen.push(src.name), [n("Poll worker training rules", { commentDeadline: "2026-12-20" })]),
    });
    expect(seen).toEqual(["Iowa notices"]);
    const later = new Date(NOW.getTime() + 8 * DAY);
    await runNoticesCheck({
      db, now: () => later, sourceIds: [s.id],
      extract: async () => [n("Poll worker training rules", { commentDeadline: "2026-12-30" }), n("Recount rules")],
    });
    const rows = await db.select().from(notices).orderBy(notices.id);
    expect(rows.map((r) => [r.title, r.commentDeadline])).toEqual([["Poll worker training rules", "2026-12-30"], ["Recount rules", null]]);
    expect(rows[0].firstSeenAt.toISOString()).toBe(NOW.toISOString());
    const [src] = await db.select().from(noticeSources).where(eq(noticeSources.id, s.id));
    expect(src.lastFound).toBe(2);
    expect(recent.lastCheckedAt).not.toBeNull();
  });

  it("leaves out campaign finance and ethics notices", async () => {
    const db = await createTestDb();
    await db.insert(noticeSources).values({ state: "North Carolina", name: "NC SBE", url: "https://a.gov" });
    const r = await runNoticesCheck({
      db, now: () => NOW,
      extract: async () => [
        n("Campaign Finance Complaints and Investigations Rules"),
        n("Building fund rules", { summary: "Disclosure of campaign finance building funds" }),
        n("Lobbyist registration", { agency: "Ethics Commission" }),
        n("Buffer zones at voting sites"),
      ],
    });
    expect((await db.select().from(notices)).map((x) => x.title)).toEqual(["Buffer zones at voting sites"]);
    expect(r.found).toBe(1);
  });

  it("records a failure and keeps going", async () => {
    const db = await createTestDb();
    await db.insert(noticeSources).values([
      { state: "Iowa", name: "Broken", url: "https://a.gov" },
      { state: "Ohio", name: "Works", url: "https://b.gov" },
    ]);
    const r = await runNoticesCheck({
      db, now: () => NOW,
      extract: async (src) => {
        if (src.name === "Broken") throw new Error("Firecrawl 500: oops");
        return [n("Ballot printing rules")];
      },
    });
    expect(r.failed).toEqual([{ name: "Broken", error: "Firecrawl 500: oops" }]);
    expect(r.checked).toBe(1);
    const [broken] = await db.select().from(noticeSources).where(eq(noticeSources.name, "Broken"));
    expect(broken.lastError).toBe("Firecrawl 500: oops");
  });
});
