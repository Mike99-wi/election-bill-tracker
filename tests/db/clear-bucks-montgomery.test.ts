import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { meetingSources, meetings } from "@/db/schema";

describe("migrations", () => {
  it("run cleanly on a fresh database", async () => {
    const db = await createTestDb();
    await db.insert(meetingSources).values({ state: "Pennsylvania", name: "Bucks", url: "https://www.buckscounty.gov/calendar.aspx?CID=49", kind: "election" });
    expect(await db.select().from(meetings)).toEqual([]);
  });
});
