import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { osBill, seedTerms, fakeClient } from "../helpers/factories";
import { runIngest } from "@/lib/ingest/run";
import { rescanBills } from "@/lib/ingest/rescan";
import { bills, filterTerms } from "@/db/schema";

describe("rescanBills", () => {
  it("hides bills that no longer match unless they have a hearing date", async () => {
    const db = await createTestDb();
    await seedTerms(db, ["ballot", "canvass"]);
    const client = fakeClient({
      Ohio: [osBill("b1", "Ballot design"), osBill("b2", "Ballot drop boxes"), osBill("b3", "Canvass and ballot timing")],
    });
    await runIngest({ db, client, now: () => new Date("2027-01-10T12:00:00Z"), jurisdictions: ["Ohio"] });
    await db.update(bills).set({ hearingDate: "2027-02-01" }).where(eq(bills.id, "b2"));
    await db.delete(filterTerms).where(eq(filterTerms.term, "ballot"));
    const r = await rescanBills(db);
    expect(r).toEqual({ removed: 1, kept: 2 });
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((b) => [b.id, b.hidden])).toEqual([["b1", true], ["b2", false], ["b3", false]]);
    expect(rows.find((b) => b.id === "b3")!.matchedTerms).toEqual(["canvass"]);
  });
});
