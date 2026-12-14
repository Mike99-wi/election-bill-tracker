import { eq } from "drizzle-orm";
import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { seedTerms, sampleBill } from "../helpers/factories";
import { bills, billPages, backupChecks, ingestCursors } from "@/db/schema";
import { runWebsiteCheck, statesNeedingWebsiteBackup } from "@/lib/backup/website";
import { parseExtractedBills, billPrompt, type ExtractedBill } from "@/lib/backup/firecrawl";
import { addBillPage } from "@/lib/settings/sources";

const NOW = new Date("2027-01-20T18:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const xb = (number: string, title: string, over: Partial<ExtractedBill> = {}): ExtractedBill => ({
  number, title, sponsors: ["Rep. A"], introducedDate: "2027-01-18", lastAction: "Filed", lastActionDate: "2027-01-18", link: `https://leg.example/${number}`, ...over,
});

async function setup(osHoursAgo: number | null, lsHoursAgo: number | null) {
  const db = await createTestDb();
  await seedTerms(db);
  await db.insert(billPages).values([
    { state: "Texas", name: "Filed today", url: "https://capitol.texas.gov/x" },
    { state: "Ohio", name: "Bills", url: "https://ohio.example/x" },
  ]);
  if (osHoursAgo !== null) await db.insert(ingestCursors).values({ jurisdiction: "Texas", lastSuccessAt: hoursAgo(osHoursAgo) });
  if (lsHoursAgo !== null) await db.insert(backupChecks).values({ source: "legiscan", jurisdiction: "Texas", lastSuccessAt: hoursAgo(lsHoursAgo) });
  // Ohio is healthy in every test.
  await db.insert(ingestCursors).values({ jurisdiction: "Ohio", lastSuccessAt: hoursAgo(2) });
  return db;
}

describe("statesNeedingWebsiteBackup", () => {
  it("lists a target state only when Open States and LegiScan are both quiet for 48 hours", async () => {
    expect(await statesNeedingWebsiteBackup(await setup(60, 60), NOW)).toContain("Texas");
    expect(await statesNeedingWebsiteBackup(await setup(60, 3), NOW)).not.toContain("Texas");
    expect(await statesNeedingWebsiteBackup(await setup(3, null), NOW)).not.toContain("Texas");
    expect(await statesNeedingWebsiteBackup(await setup(60, 60), NOW)).not.toContain("Ohio");
  });
});

describe("runWebsiteCheck", () => {
  it("does nothing while the state's regular sources work", async () => {
    const db = await setup(3, null);
    const calls: string[] = [];
    const s = await runWebsiteCheck({ db, now: () => NOW, extract: async (p) => (calls.push(p.state), []) });
    expect(calls).toEqual([]);
    expect(s.checked).toBe(0);
  });

  it("reads the down state's pages and saves new matching bills", async () => {
    const db = await setup(60, null);
    await db.insert(bills).values(sampleBill({ id: "ocd-bill/tx1", jurisdiction: "Texas", identifier: "HB 1", introducedDate: "2027-01-10" }));
    const calls: string[] = [];
    const s = await runWebsiteCheck({
      db,
      now: () => NOW,
      extract: async (p, _t, terms) => {
        calls.push(p.state);
        expect(terms).toContain("ballot");
        return [xb("HB 1", "Voter ID"), xb("HB 0045", "Absentee ballot drop boxes"), xb("HB 46", "Highway funding")];
      },
    });
    expect(calls).toEqual(["Texas"]);
    expect(s).toMatchObject({ checked: 1, found: 1 });
    expect(s.statesDown).toContain("Texas");
    expect(s.statesDown).not.toContain("Ohio");
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((r) => [r.id, r.source, r.identifier])).toEqual([
      ["ocd-bill/tx1", "openstates", "HB 1"],
      ["web:TX:HB45:2027", "web", "HB 45"],
    ]);
    expect(rows[1]).toMatchObject({ openstatesUrl: null, stateUrl: "https://leg.example/HB 0045", sponsors: [{ name: "Rep. A", primary: true }] });
  });

  it("never guesses a date: undated bills are skipped, last-action-only bills aren't new", async () => {
    const db = await setup(60, null);
    await runWebsiteCheck({
      db,
      now: () => NOW,
      extract: async () => [
        xb("SB 915", "Absentee ballot drop boxes", { introducedDate: null, lastActionDate: null }),
        xb("SB 916", "Absentee ballot witnesses", { introducedDate: null, lastActionDate: NOW.toISOString().slice(0, 10) }),
      ],
    });
    const rows = await db.select().from(bills).where(eq(bills.source, "web"));
    expect(rows.map((r) => [r.identifier, r.backfilled])).toEqual([["SB 916", true]]);
  });

  it("checks a page on request even when nothing is down, and records errors", async () => {
    const db = await setup(3, 3);
    const [tx] = await db.select().from(billPages).orderBy(billPages.id);
    const s = await runWebsiteCheck({ db, now: () => NOW, pageIds: [tx.id], extract: async () => { throw new Error("Firecrawl 402: out of credits"); } });
    expect(s.failed).toEqual([{ name: "Texas: Filed today", error: "Firecrawl 402: out of credits" }]);
    const [after] = await db.select().from(billPages).orderBy(billPages.id);
    expect(after.lastError).toBe("Firecrawl 402: out of credits");
  });
});

describe("bill page extraction", () => {
  it("keeps well-formed bills and drops junk", () => {
    const out = parseExtractedBills(
      [
        { number: "HB 12", title: "Voter rolls", sponsors: ["A", 3], introducedDate: "2027-01-02", link: "/bill/HB12" },
        { number: "Resolutions", title: "x" },
        { title: "No number" },
        { number: "SB 3", title: "Ballots", introducedDate: "Jan 2", link: "javascript:alert(1)" },
      ],
      "https://leg.example/list",
    );
    expect(out).toEqual([
      { number: "HB 12", title: "Voter rolls", sponsors: ["A"], introducedDate: "2027-01-02", lastAction: null, lastActionDate: null, link: "https://leg.example/bill/HB12" },
      { number: "SB 3", title: "Ballots", sponsors: [], introducedDate: null, lastAction: null, lastActionDate: null, link: null },
    ]);
  });
  it("asks only for election bills", () => {
    expect(billPrompt("Texas", "2027-01-20", ["ballot", "voter"])).toMatch(/elections or voting, or mentions any of: ballot, voter/);
  });
});

describe("addBillPage", () => {
  it("accepts target states and placeholders, rejects others", async () => {
    const db = await createTestDb();
    await addBillPage(db, { state: "Wisconsin", name: "Senate bills", url: "https://docs.legis.wisconsin.gov/{oddyear}/proposals/reg/sen/bill" });
    await expect(addBillPage(db, { state: "Oregon", name: "x", url: "https://x.example" })).rejects.toThrow("target states");
    await expect(addBillPage(db, { state: "Texas", name: "x", url: "not a url" })).rejects.toThrow("https://");
  });
});
