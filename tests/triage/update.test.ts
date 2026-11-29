import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills, triage, triageHistory } from "@/db/schema";
import { updateTriage } from "@/lib/triage/update";

describe("updateTriage", () => {
  it("writes history with changedBy", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "a" }));
    await db.insert(triage).values({ billId: "a" });
    await updateTriage(db, "a", { status: "Testify", hearingDate: "2027-02-01" }, "mike@co.com");
    await updateTriage(db, "a", { notes: "Draft testimony" }, "ann@co.com");
    const [t] = await db.select().from(triage);
    expect(t).toMatchObject({ status: "Testify", hearingDate: "2027-02-01", notes: "Draft testimony", updatedBy: "ann@co.com" });
    const h = await db.select().from(triageHistory).orderBy(triageHistory.id);
    expect(h.map((x) => [x.status, x.hearingDate, x.notes, x.changedBy])).toEqual([
      ["Testify", "2027-02-01", "", "mike@co.com"],
      ["Testify", "2027-02-01", "Draft testimony", "ann@co.com"],
    ]);
  });
  it("can clear hearing date", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "a" }));
    await db.insert(triage).values({ billId: "a", hearingDate: "2027-02-01" });
    await updateTriage(db, "a", { hearingDate: null }, "m@co.com");
    const [t] = await db.select().from(triage);
    expect(t.hearingDate).toBeNull();
  });
});
