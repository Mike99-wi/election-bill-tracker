import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills } from "@/db/schema";
import { listBills, getBill, filtersFromParams, listYears } from "@/lib/bills/query";
import type { DB } from "@/db/types";

const NOW = new Date("2027-01-10T15:00:00Z");

async function seed(db: DB) {
  await db.insert(bills).values([
    sampleBill({ id: "a", jurisdiction: "Ohio", identifier: "HB 1", title: "Ballot design", introducedDate: "2027-01-03", firstSeenAt: new Date("2027-01-09T12:00:00Z") }),
    sampleBill({ id: "b", jurisdiction: "Texas", identifier: "SB 2", title: "Canvass timing", abstract: "Sets drop box hours", introducedDate: "2027-01-05", firstSeenAt: new Date("2027-01-01T12:00:00Z") }),
    sampleBill({ id: "c", jurisdiction: "Texas", identifier: "HB 3", title: "Voter rolls", introducedDate: "2027-01-04", hidden: true, firstSeenAt: new Date("2027-01-09T12:00:00Z") }),
    sampleBill({ id: "d", jurisdiction: "Utah", identifier: "HB 4", title: "Old ballot law", introducedDate: "2026-02-01", backfilled: true, firstSeenAt: new Date("2027-01-09T12:00:00Z") }),
  ]);
}

describe("listBills", () => {
  it("hides hidden bills by default, newest first", async () => {
    const db = await createTestDb();
    await seed(db);
    const r = await listBills(db, {}, NOW);
    expect(r.rows.map((x) => x.id)).toEqual(["b", "a", "d"]);
    expect(r.total).toBe(3);
  });
  it("can show hidden bills", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { state: "Texas", showHidden: true }, NOW)).rows.map((x) => x.id)).toEqual(["b", "c"]);
  });
  it("filters by introduced date range", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { showHidden: true, introducedFrom: "2027-01-04", introducedTo: "2027-01-04" }, NOW)).rows.map((x) => x.id)).toEqual(["c"]);
  });
  it("search matches abstract and bill number", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { q: "drop box" }, NOW)).rows.map((x) => x.id)).toEqual(["b"]);
    expect((await listBills(db, { q: "HB 1" }, NOW)).rows.map((x) => x.id)).toEqual(["a"]);
  });
  it("newThisWeek counts visible, non-backfilled bills first seen in the last 7 days", async () => {
    const db = await createTestDb();
    await seed(db);
    const r = await listBills(db, { state: "Texas" }, NOW);
    expect(r.newThisWeek).toBe(1); // only "a": b is older, c hidden, d backfilled
  });
  it("newOnly limits to the same set", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { newOnly: true }, NOW)).rows.map((x) => x.id)).toEqual(["a"]);
  });
  it("getBill returns the bill or null", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await getBill(db, "a"))?.title).toBe("Ballot design");
    expect(await getBill(db, "missing")).toBeNull();
  });
  it("filtersFromParams parses and ignores junk", () => {
    expect(filtersFromParams({ state: "Ohio", hidden: "1", new: "1", fav: "1", from: "bad", to: "2027-01-02", page: "-3", year: "2026" })).toEqual({
      state: "Ohio", showHidden: true, newOnly: true, favoritesOnly: true, introducedFrom: undefined, introducedTo: "2027-01-02", q: undefined, page: 1, year: 2026,
    });
    expect(filtersFromParams({ year: "abc" }).year).toBeUndefined();
  });
  it("filters by year introduced", async () => {
    const db = await createTestDb();
    await seed(db);
    expect((await listBills(db, { year: 2026, showHidden: true }, NOW)).rows.map((x) => x.id)).toEqual(["d"]);
    expect((await listBills(db, { year: 2027 }, NOW)).rows.map((x) => x.id)).toEqual(["b", "a"]);
  });
  it("listYears returns the years bills were introduced, newest first", async () => {
    const db = await createTestDb();
    await seed(db);
    expect(await listYears(db)).toEqual([2027, 2026]);
  });
});

describe("priority topics", () => {
  it("lists national popular vote and ranked choice bills first, then newest first", async () => {
    const { createTestDb } = await import("../helpers/testDb");
    const { sampleBill } = await import("../helpers/factories");
    const { bills, filterTerms } = await import("@/db/schema");
    const { listBills } = await import("@/lib/bills/query");
    const db = await createTestDb();
    await db.insert(filterTerms).values([
      { term: "national popular vote", type: "priority" },
      { term: "ranked choice", type: "priority" },
    ]);
    await db.insert(bills).values([
      sampleBill({ id: "new", identifier: "HB 9", title: "Relating to poll workers", introducedDate: "2027-01-10" }),
      sampleBill({ id: "rcv", identifier: "HB 2", title: "Prohibits ranked-choice voting", introducedDate: "2027-01-02" }),
      sampleBill({ id: "npv", identifier: "SB 1", title: "Interstate compact", abstract: "Joins the agreement to elect the President by National Popular Vote.", introducedDate: "2027-01-01" }),
      sampleBill({ id: "mid", identifier: "HB 5", title: "Relating to absentee ballots", introducedDate: "2027-01-05" }),
    ]);
    const { rows, priority } = await listBills(db, {});
    expect(rows.map((r) => r.id)).toEqual(["rcv", "npv", "new", "mid"]);
    const { isPriorityBill } = await import("@/lib/filter/match");
    expect(rows.map((r) => isPriorityBill(r, priority))).toEqual([true, true, false, false]);
  });
});
