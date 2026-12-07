import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { noticeSources, notices, filterTerms } from "@/db/schema";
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

  it("keeps only notices clearly about elections, and clears out ones saved earlier that are not", async () => {
    const db = await createTestDb();
    await db.insert(filterTerms).values([{ term: "ballot", type: "include" }, { term: "election", type: "include" }]);
    const [ak] = await db.insert(noticeSources).values({ state: "Alaska", name: "Online Public Notices", url: "https://a.gov" }).returning();
    await db.insert(notices).values({ sourceId: ak.id, title: "Proposed changes to commercial salmon fishing regulations", agency: "Board of Fisheries" });
    await runNoticesCheck({
      db, now: () => NOW,
      extract: async () => [
        n("Sport fishing bag limits", { agency: "Department of Fish and Game" }),
        n("Proposed regulation 6 AAC 25", { agency: "Division of Elections" }),
        n("Absentee ballot envelope design", { agency: "Lieutenant Governor" }),
        n("EL 6 uniform instructions", { summary: "Changes precinct procedures for absentee voters" }),
        n("Business license fees", { agency: "Secretary of State" }),
      ],
    });
    expect((await db.select().from(notices).orderBy(notices.id)).map((x) => x.title)).toEqual([
      "Proposed regulation 6 AAC 25", "Absentee ballot envelope design", "EL 6 uniform instructions",
    ]);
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

describe("comment details", () => {
  it("opens open notices once for how to comment, and keeps details and dates through later list checks", async () => {
    const db = await createTestDb();
    await db.insert(filterTerms).values([{ term: "ballot", type: "include" }]);
    const [s] = await db.insert(noticeSources).values({ state: "Wisconsin", name: "WI", url: "https://a.gov" }).returning();
    const opened: string[] = [];
    const readDetails = async (url: string) => {
      opened.push(url);
      return {
        commentDeadline: "2026-12-18", commentTime: "4:30 p.m.", commentHow: "Email or mail to the Elections Commission, PO Box 7984, Madison WI 53707.",
        commentEmail: "elections@wi.gov", commentUrl: "https://comments.wi.gov/form", hearingDate: null, hearingDetails: null,
      };
    };
    const list = [
      n("Absentee ballot envelope rule", { url: "https://a.gov/rule1" }),
      n("Ballot design rule", { url: "https://a.gov/rule2", commentDeadline: "2026-11-01" }),
      n("Ballot box rule"),
    ];
    const r = await runNoticesCheck({ db, now: () => NOW, extract: async () => list, readDetails });
    expect(opened).toEqual(["https://a.gov/rule1"]);
    expect(r.detailsRead).toBe(1);
    await runNoticesCheck({ db, now: () => new Date(NOW.getTime() + DAY), sourceIds: [s.id], extract: async () => list, readDetails });
    expect(opened).toHaveLength(1);
    const [row] = await db.select().from(notices).where(eq(notices.title, "Absentee ballot envelope rule"));
    expect(row).toMatchObject({
      commentDeadline: "2026-12-18", commentTime: "4:30 p.m.", commentEmail: "elections@wi.gov", commentUrl: "https://comments.wi.gov/form",
    });
  });

  it("marks a notice it couldn't open and moves on", async () => {
    const db = await createTestDb();
    await db.insert(filterTerms).values([{ term: "ballot", type: "include" }]);
    await db.insert(noticeSources).values({ state: "Iowa", name: "IA", url: "https://a.gov" });
    const r = await runNoticesCheck({
      db, now: () => NOW,
      extract: async () => [n("Ballot rule", { url: "https://a.gov/x", commentDeadline: "2026-12-20" })],
      readDetails: async () => { throw new Error("Firecrawl 408"); },
    });
    expect(r.detailsRead).toBe(0);
    const [row] = await db.select().from(notices);
    expect(row.detailsCheckedAt).not.toBeNull();
    expect(row.commentDeadline).toBe("2026-12-20");
  });
});
