import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { noticeSources, notices } from "@/db/schema";
import { listNotices, listDigestNotices } from "@/lib/notices/query";
import { setNoticeHidden } from "@/lib/notices/update";

const OLD = new Date("2026-10-01T00:00:00Z");

describe("listNotices", () => {
  it("splits open and closed notices, open ones by soonest deadline, filtered by state", async () => {
    const db = await createTestDb();
    const [oh, nc] = await db
      .insert(noticeSources)
      .values([
        { state: "Ohio", name: "Register of Ohio", url: "https://a.gov" },
        { state: "North Carolina", name: "NC SBE", url: "https://b.gov" },
      ])
      .returning();
    const today = "2026-12-01";
    await db.insert(notices).values([
      { sourceId: oh.id, title: "Later deadline", commentDeadline: "2027-01-04" },
      { sourceId: nc.id, title: "Sooner deadline", commentDeadline: "2026-12-10" },
      { sourceId: oh.id, title: "Hearing ahead, no deadline", hearingDate: "2026-12-07" },
      { sourceId: nc.id, title: "Closed", commentDeadline: "2026-11-25" },
      { sourceId: oh.id, title: "No dates, seen recently", firstSeenAt: new Date("2026-11-20T00:00:00Z") },
      { sourceId: oh.id, title: "No dates, seen long ago", firstSeenAt: new Date("2026-08-01T00:00:00Z") },
    ]);
    const open = await listNotices(db, { today });
    expect(open.map((r) => r.title)).toEqual([
      "Hearing ahead, no deadline", "Sooner deadline", "Later deadline", "No dates, seen recently",
    ]);
    expect(open[1].source.name).toBe("NC SBE");
    expect((await listNotices(db, { today, closed: true })).map((r) => r.title)).toEqual(["Closed", "No dates, seen long ago"]);
    expect((await listNotices(db, { today, state: "North Carolina" })).map((r) => r.title)).toEqual(["Sooner deadline"]);
  });

  it("leaves hidden notices out unless asked, and filters by type", async () => {
    const db = await createTestDb();
    const [src] = await db.insert(noticeSources).values({ state: "Ohio", name: "Register", url: "https://a.gov" }).returning();
    const [a, b] = await db.insert(notices).values([
      { sourceId: src.id, title: "Hidden one", noticeType: "Proposed rule", commentDeadline: "2026-12-20" },
      { sourceId: src.id, title: "Scope one", noticeType: "Scope statement", commentDeadline: "2026-12-21" },
      { sourceId: src.id, title: "Rule one", noticeType: "Emergency rule", commentDeadline: "2026-12-22" },
    ]).returning();
    await setNoticeHidden(db, a.id, true);
    const today = "2026-12-02";
    expect((await listNotices(db, { today })).map((r) => r.title)).toEqual(["Scope one", "Rule one"]);
    expect((await listNotices(db, { today, includeHidden: true })).map((r) => r.title)).toEqual(["Hidden one", "Scope one", "Rule one"]);
    expect((await listNotices(db, { today, type: "rule" })).map((r) => r.title)).toEqual(["Rule one"]);
    expect(b.hidden).toBe(false);
    await expect(setNoticeHidden(db, 9999, true)).rejects.toThrow(/no longer on the site/);
  });

  it("lists visible new notices and coming deadlines and hearings for the Monday email", async () => {
    const db = await createTestDb();
    const [src] = await db.insert(noticeSources).values({ state: "Iowa", name: "Rules", url: "https://a.gov" }).returning();
    const [, , hidden] = await db.insert(notices).values([
      { sourceId: src.id, title: "Deadline soon", commentDeadline: "2026-12-10", firstSeenAt: OLD },
      { sourceId: src.id, title: "Hearing soon, deadline later", hearingDate: "2026-12-08", commentDeadline: "2027-01-30", firstSeenAt: OLD },
      { sourceId: src.id, title: "Hidden soon", commentDeadline: "2026-12-09", firstSeenAt: OLD },
      { sourceId: src.id, title: "Too far", commentDeadline: "2027-01-30", firstSeenAt: OLD },
      { sourceId: src.id, title: "Past", commentDeadline: "2026-11-30", firstSeenAt: OLD },
      { sourceId: src.id, title: "New, no dates", firstSeenAt: new Date("2026-11-30T15:00:00Z") },
      { sourceId: src.id, title: "New but already closed", commentDeadline: "2026-11-25", firstSeenAt: new Date("2026-11-30T15:00:00Z") },
    ]).returning();
    await setNoticeHidden(db, hidden.id, true);
    const rows = await listDigestNotices(db, { today: "2026-12-02", until: "2026-12-23", newSince: new Date("2026-11-25T00:00:00Z") });
    expect(rows.map((r) => r.title)).toEqual(["Hearing soon, deadline later", "Deadline soon", "New, no dates"]);
  });
});
