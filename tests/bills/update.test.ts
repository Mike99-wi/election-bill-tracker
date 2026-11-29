import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills } from "@/db/schema";
import { setHearingDate, setHidden } from "@/lib/bills/update";

describe("bill updates", () => {
  it("sets and clears a hearing date", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "a" }));
    await setHearingDate(db, "a", "2027-02-01");
    expect((await db.select().from(bills))[0].hearingDate).toBe("2027-02-01");
    await setHearingDate(db, "a", null);
    expect((await db.select().from(bills))[0].hearingDate).toBeNull();
  });
  it("rejects a malformed date", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "a" }));
    await expect(setHearingDate(db, "a", "next tuesday")).rejects.toThrow(/date/);
  });
  it("hides and unhides", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "a" }));
    await setHidden(db, "a", true);
    expect((await db.select().from(bills))[0].hidden).toBe(true);
    await setHidden(db, "a", false);
    expect((await db.select().from(bills))[0].hidden).toBe(false);
  });
  it("reports a missing bill", async () => {
    const db = await createTestDb();
    await expect(setHidden(db, "nope", true)).rejects.toThrow(/no longer on the site/);
  });
});
