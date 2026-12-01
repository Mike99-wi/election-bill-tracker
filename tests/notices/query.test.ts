import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { noticeSources, notices } from "@/db/schema";
import { listNotices } from "@/lib/notices/query";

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
});
