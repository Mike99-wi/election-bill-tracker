import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { osBill, seedTerms, fakeClient } from "../helpers/factories";
import { runIngest } from "@/lib/ingest/run";
import { rescanBills } from "@/lib/ingest/rescan";
import { bills, triage, filterTerms } from "@/db/schema";

describe("rescanBills", () => {
  it("removes untriaged bills that no longer match, keeps triaged ones", async () => {
    const db = await createTestDb();
    await seedTerms(db, ["ballot", "canvass"]);
    const client = fakeClient({
      Ohio: [osBill("b1", "Ballot design"), osBill("b2", "Ballot drop boxes"), osBill("b3", "Canvass and ballot timing")],
    });
    await runIngest({ db, client, now: () => new Date("2027-01-10T12:00:00Z"), jurisdictions: ["Ohio"] });
    await db.update(triage).set({ status: "Watching" }).where(eq(triage.billId, "b2"));
    await db.delete(filterTerms).where(eq(filterTerms.term, "ballot"));
    const r = await rescanBills(db);
    expect(r).toEqual({ removed: 1, kept: 2 });
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((b) => [b.id, b.matchedTerms])).toEqual([["b2", []], ["b3", ["canvass"]]]);
  });

  it("keeps New bills that have notes, a hearing date or history", async () => {
    const db = await createTestDb();
    await seedTerms(db, ["ballot"]);
    const client = fakeClient({ Ohio: [osBill("n1", "Ballot a"), osBill("n2", "Ballot b"), osBill("n3", "Ballot c")] });
    await runIngest({ db, client, now: () => new Date("2027-01-10T12:00:00Z"), jurisdictions: ["Ohio"] });
    await db.update(triage).set({ notes: "ask Ann" }).where(eq(triage.billId, "n1"));
    await db.update(triage).set({ hearingDate: "2027-02-01" }).where(eq(triage.billId, "n2"));
    await db.delete(filterTerms).where(eq(filterTerms.term, "ballot"));
    const r = await rescanBills(db);
    expect(r).toEqual({ removed: 1, kept: 2 });
    expect((await db.select().from(bills).orderBy(bills.id)).map((b) => b.id)).toEqual(["n1", "n2"]);
  });
});
