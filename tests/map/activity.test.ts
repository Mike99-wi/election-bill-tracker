import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills, meetings, meetingSources, newsItems } from "@/db/schema";
import { stateActivity } from "@/lib/map/activity";
import { US_STATE_PATHS } from "@/lib/map/us-states";

describe("stateActivity", () => {
  it("counts upcoming meetings, this week's new bills and this week's news per state", async () => {
    const db = await createTestDb();
    const now = new Date("2026-12-20T18:00:00Z");
    const [oh] = await db.insert(meetingSources).values({ state: "Ohio", name: "Franklin", url: "https://oh/1", kind: "election" }).returning();
    await db.insert(meetings).values([
      { sourceId: oh.id, title: "Board meeting", date: "2026-12-28" },
      { sourceId: oh.id, title: "Old meeting", date: "2026-12-01" },
      { sourceId: oh.id, title: "Far off", date: "2027-02-01" },
      { sourceId: oh.id, title: "Filing deadline", date: "2026-12-22", entryType: "deadline" },
    ]);
    await db.insert(bills).values([
      sampleBill({ id: "b1", jurisdiction: "Texas", firstSeenAt: new Date("2026-12-19T00:00:00Z") }),
      sampleBill({ id: "b2", jurisdiction: "Texas", firstSeenAt: new Date("2026-11-01T00:00:00Z") }),
      sampleBill({ id: "b3", jurisdiction: "Ohio", firstSeenAt: new Date("2026-12-19T00:00:00Z"), hidden: true }),
    ]);
    await db.insert(newsItems).values({ dedupeKey: "a", url: "https://x", title: "Clerk", state: "Ohio", firstSeenAt: new Date("2026-12-18T00:00:00Z") });
    const a = await stateActivity(db, now);
    expect(a.get("Ohio")).toEqual({ meetings: 1, bills: 0, news: 1 });
    expect(a.get("Texas")).toEqual({ meetings: 0, bills: 1, news: 0 });
  });

  it("has an outline for every state and DC", () => {
    expect(US_STATE_PATHS).toHaveLength(51);
    expect(US_STATE_PATHS.map((s) => s.name)).toContain("Wisconsin");
  });
});
