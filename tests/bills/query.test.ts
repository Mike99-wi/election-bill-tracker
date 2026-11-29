import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills, triage } from "@/db/schema";
import { listBills, getBill } from "@/lib/bills/query";
import type { DB } from "@/db/types";

async function seed(db: DB) {
  await db.insert(bills).values([
    sampleBill({ id: "a", jurisdiction: "Ohio", identifier: "HB 1", title: "Ballot design", introducedDate: "2027-01-03" }),
    sampleBill({ id: "b", jurisdiction: "Texas", identifier: "SB 2", title: "Canvass timing", abstract: "Sets drop box hours", introducedDate: "2027-01-05" }),
    sampleBill({ id: "c", jurisdiction: "Texas", identifier: "HB 3", title: "Voter rolls", introducedDate: "2027-01-04" }),
  ]);
  await db.insert(triage).values([{ billId: "a" }, { billId: "b", status: "Watching" }, { billId: "c", status: "No action" }]);
}

describe("listBills", () => {
  it("default hides No action, newest first", async () => {
    const db = await createTestDb();
    await seed(db);
    const r = await listBills(db, {});
    expect(r.rows.map((x) => x.id)).toEqual(["b", "a"]);
    expect(r.total).toBe(2);
    expect(r.rows[0].triage.status).toBe("Watching");
  });
  it("filters by state and status", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { state: "Texas", status: "all" })).rows.map((x) => x.id)).toEqual(["b", "c"]);
    expect((await listBills(db, { status: "No action" })).rows.map((x) => x.id)).toEqual(["c"]);
  });
  it("filters by introduced date range", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { status: "all", introducedFrom: "2027-01-04", introducedTo: "2027-01-04" })).rows.map((x) => x.id)).toEqual(["c"]);
  });
  it("search matches abstract", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { q: "drop box" })).rows.map((x) => x.id)).toEqual(["b"]);
  });
  it("newCount counts New regardless of page and filters", async () => {
    const db = await createTestDb();
    await seed(db);
    const r = await listBills(db, { state: "Texas", page: 5 });
    expect(r.rows).toEqual([]);
    expect(r.newCount).toBe(1);
  });
  it("getBill returns history newest first, or null", async () => {
    const db = await createTestDb();
    await seed(db);
    const g = await getBill(db, "a");
    expect(g?.bill.title).toBe("Ballot design");
    expect(g?.history).toEqual([]);
    expect(await getBill(db, "missing")).toBeNull();
    await db.update(triage).set({ status: "Letter" }).where(eq(triage.billId, "a"));
    expect((await getBill(db, "a"))?.triage.status).toBe("Letter");
  });
});
