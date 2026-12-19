import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { seedTerms, sampleBill } from "../helpers/factories";
import { bills, backupChecks } from "@/db/schema";
import { createLegiscanClient, type LegiscanClient, type LSBill, type LSMasterEntry } from "@/lib/legiscan/client";
import { normalizeLegiscanBill } from "@/lib/legiscan/normalize";
import { runLegiscanCheck } from "@/lib/backup/legiscan";

const NOW = new Date("2027-01-20T18:00:00Z");
const SINCE = new Date("2026-11-01");

const entry = (bill_id: number, number: string, title: string, over: Partial<LSMasterEntry> = {}): LSMasterEntry => ({
  bill_id, number, title, description: title, last_action: "Introduced", last_action_date: "2027-01-15", status_date: "2027-01-15", ...over,
});
const lsBill = (bill_id: number, number: string, title: string, state = "OH"): LSBill => ({
  bill_id, bill_number: number, state, title, description: title,
  state_link: `https://legislature.example/${number}`, url: `https://legiscan.com/${state}/bill/${number}/2027`,
  session: { year_start: 2027, year_end: 2028, session_name: "137th General Assembly" },
  committee: { name: "Government Oversight" },
  history: [{ date: "2027-01-15", action: "Introduced" }, { date: "2027-01-16", action: "Referred to committee" }],
  sponsors: [{ name: "Rep. B", sponsor_type_id: 2, sponsor_order: 2 }, { name: "Rep. A", sponsor_type_id: 1, sponsor_order: 1 }],
  texts: [{ date: "2027-01-15", state_link: "https://legislature.example/text.pdf" }],
});

function fakeLegiscan(lists: Record<string, LSMasterEntry[] | Error>, full: Record<number, LSBill>) {
  const lookups: number[] = [];
  const client: LegiscanClient = {
    findBill: async () => [],
    async masterList(code) {
      const l = lists[code] ?? [];
      if (l instanceof Error) throw l;
      return { session: { yearStart: 2027, yearEnd: 2028, name: "137th" }, bills: l };
    },
    async getBill(id) {
      lookups.push(id);
      return full[id];
    },
  };
  return { client, lookups };
}

describe("LegiScan client", () => {
  it("reads the master list and skips the session entry", async () => {
    const fetch = async () =>
      new Response(JSON.stringify({ status: "OK", masterlist: { session: { year_start: 2027, year_end: 2028, session_name: "S" }, "0": entry(1, "HB1", "Voter ID") } }));
    const ml = await createLegiscanClient({ apiKey: "k", fetch: fetch as typeof globalThis.fetch }).masterList("OH");
    expect(ml.session).toEqual({ yearStart: 2027, yearEnd: 2028, name: "S" });
    expect(ml.bills.map((b) => b.number)).toEqual(["HB1"]);
  });
  it("turns an error reply into an error", async () => {
    const fetch = async () => new Response(JSON.stringify({ status: "ERROR", alert: { message: "Invalid API key" } }));
    await expect(createLegiscanClient({ apiKey: "k", fetch: fetch as typeof globalThis.fetch }).masterList("OH")).rejects.toThrow("Invalid API key");
  });
});

describe("normalizeLegiscanBill", () => {
  it("maps a LegiScan bill to the site's fields", () => {
    const n = normalizeLegiscanBill(lsBill(9, "HB0012", "Absentee ballot drop boxes"), "2027-01-20");
    expect(n).toMatchObject({
      jurisdiction: "Ohio", session: "137th General Assembly", identifier: "HB 12", introducedDate: "2027-01-15",
      latestAction: "Referred to committee", latestActionDate: "2027-01-16", committee: "Government Oversight",
      openstatesUrl: null, stateUrl: "https://legislature.example/HB0012", textUrl: "https://legislature.example/text.pdf", abstract: null,
    });
    expect(n.sponsors).toEqual([{ name: "Rep. A", primary: true }, { name: "Rep. B", primary: false }]);
  });
});

describe("runLegiscanCheck", () => {
  it("adds matching bills Open States doesn't have, and skips ones it does", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await db.insert(bills).values(sampleBill({ id: "ocd-bill/1", jurisdiction: "Ohio", identifier: "HB 1", introducedDate: "2027-01-05" }));
    const { client, lookups } = fakeLegiscan(
      { OH: [entry(1, "HB1", "Voter registration"), entry(2, "HB2", "Absentee ballot return"), entry(3, "HB3", "Dairy rules"), entry(4, "HB4", "Election code", { last_action_date: "2026-03-01", status_date: "2026-03-01" })] },
      { 2: lsBill(2, "HB2", "Absentee ballot return") },
    );
    const s = await runLegiscanCheck({ db, client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio"] });
    expect(lookups).toEqual([2]);
    expect(s.newBills).toBe(1);
    expect(s.checked).toEqual(["Ohio"]);
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((r) => [r.id, r.source])).toEqual([["legiscan:2", "legiscan"], ["ocd-bill/1", "openstates"]]);
    expect(rows[0]).toMatchObject({ identifier: "HB 2", matchedTerms: ["ballot", "absentee"], backfilled: false });
    const [check] = await db.select().from(backupChecks);
    expect(check).toMatchObject({ source: "legiscan", jurisdiction: "Ohio", lastFound: 1, lastError: null });
  });

  it("updates a LegiScan bill it already saved without looking it up again", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    const lists = { OH: [entry(2, "HB2", "Absentee ballot return")] };
    const first = fakeLegiscan(lists, { 2: lsBill(2, "HB2", "Absentee ballot return") });
    await runLegiscanCheck({ db, client: first.client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio"] });
    const later = fakeLegiscan({ OH: [entry(2, "HB2", "Absentee ballot return", { last_action: "Passed House", last_action_date: "2027-02-01" })] }, {});
    const s = await runLegiscanCheck({ db, client: later.client, now: () => new Date("2027-02-02T18:00:00Z"), since: SINCE, jurisdictions: ["Ohio"] });
    expect(later.lookups).toEqual([]);
    expect(s.updated).toBe(1);
    const [row] = await db.select().from(bills).where(eq(bills.id, "legiscan:2"));
    expect(row.latestAction).toBe("Passed House");
  });

  it("stops looking up bills at the cap and leaves the state due", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    const { client } = fakeLegiscan(
      { OH: [entry(2, "HB2", "Election code"), entry(3, "HB3", "Voter rolls")] },
      { 2: lsBill(2, "HB2", "Election code"), 3: lsBill(3, "HB3", "Voter rolls") },
    );
    const s = await runLegiscanCheck({ db, client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio"], maxLookups: 1 });
    expect(s.newBills).toBe(1);
    expect(s.skipped).toEqual(["Ohio"]);
    expect(await db.select().from(backupChecks)).toHaveLength(0);
  });

  it("records a state's failure and keeps going", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    const { client } = fakeLegiscan({ OH: new Error("LegiScan returned 503"), IA: [] }, {});
    const s = await runLegiscanCheck({ db, client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio", "Iowa"] });
    expect(s.failed).toEqual([{ jurisdiction: "Ohio", error: "LegiScan returned 503" }]);
    expect(s.checked).toEqual(["Iowa"]);
    const rows = await db.select().from(backupChecks).orderBy(backupChecks.jurisdiction);
    expect(rows.map((r) => [r.jurisdiction, r.lastError, r.lastSuccessAt !== null])).toEqual([["Iowa", null, true], ["Ohio", "LegiScan returned 503", false]]);
  });

  it("skips states checked in the last 20 hours unless forced", async () => {
    const db = await createTestDb();
    const { client } = fakeLegiscan({}, {});
    await runLegiscanCheck({ db, client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio"] });
    const again = await runLegiscanCheck({ db, client, now: () => new Date(NOW.getTime() + 3_600_000), since: SINCE, jurisdictions: ["Ohio"] });
    expect(again.checked).toEqual([]);
    const forced = await runLegiscanCheck({ db, client, now: () => new Date(NOW.getTime() + 3_600_000), since: SINCE, jurisdictions: ["Ohio"], force: true });
    expect(forced.checked).toEqual(["Ohio"]);
  });
});

describe("runLegiscanCheck only when needed", () => {
  it("skips states whose Open States check succeeded in the last 48 hours, unless forced", async () => {
    const db = await createTestDb();
    const { ingestCursors } = await import("@/db/schema");
    await db.insert(ingestCursors).values([
      { jurisdiction: "Ohio", lastSuccessAt: new Date(NOW.getTime() - 3_600_000) },
      { jurisdiction: "Iowa", lastSuccessAt: new Date(NOW.getTime() - 72 * 3_600_000) },
    ]);
    const { client } = fakeLegiscan({}, {});
    const s = await runLegiscanCheck({ db, client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio", "Iowa"] });
    expect(s.checked).toEqual(["Iowa"]);
    const forced = await runLegiscanCheck({ db, client, now: () => NOW, since: SINCE, jurisdictions: ["Ohio"], force: true });
    expect(forced.checked).toEqual(["Ohio"]);
  });
});
