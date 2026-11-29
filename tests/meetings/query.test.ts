import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { meetingSources, meetings } from "@/db/schema";
import { listMeetings } from "@/lib/meetings/query";

describe("listMeetings", () => {
  it("lists upcoming meetings soonest first with their source, filtered by state", async () => {
    const db = await createTestDb();
    const [oh, nc] = await db
      .insert(meetingSources)
      .values([
        { state: "Ohio", name: "Cuyahoga BOE", url: "https://a.gov", kind: "election" },
        { state: "North Carolina", name: "NC SBE", url: "https://b.gov", kind: "election" },
      ])
      .returning();
    await db.insert(meetings).values([
      { sourceId: oh.id, title: "Board Meeting", date: "2026-12-15" },
      { sourceId: oh.id, title: "Old Meeting", date: "2026-11-20" },
      { sourceId: nc.id, title: "State Board Meeting", date: "2026-12-08" },
    ]);
    const today = "2026-11-29";
    const all = await listMeetings(db, { today });
    expect(all.map((r) => [r.title, r.source.name])).toEqual([
      ["State Board Meeting", "NC SBE"],
      ["Board Meeting", "Cuyahoga BOE"],
    ]);
    expect((await listMeetings(db, { today, state: "Ohio" })).map((r) => r.title)).toEqual(["Board Meeting"]);
    expect((await listMeetings(db, { today, past: true })).map((r) => r.title)).toEqual(["Old Meeting"]);
    expect((await listMeetings(db, { today, until: "2026-12-10" })).map((r) => r.title)).toEqual(["State Board Meeting"]);
  });
});
