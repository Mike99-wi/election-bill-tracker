import { describe, it, expect } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { seedTerms, sampleBill } from "../helpers/factories";
import { bills, billPages, ingestCursors } from "@/db/schema";
import { createArizonaLookup, refreshArizonaWebBills, describeAction } from "@/lib/backup/arizona";
import { runWebsiteCheck } from "@/lib/backup/website";

/** Answers like apps.azleg.gov did for HCR 2051 (2026). IDs are not in bill-number order: HCR 2052 is 85544. */
function fakeAzleg() {
  const calls: string[] = [];
  const routes: Record<string, unknown> = {
    "/api/Session/": [
      { SessionId: 131, Code: "1R", Name: "2027 - Fifty-eighth Legislature - First Regular Session" },
      { SessionId: 130, Code: "2R", Name: "2026 - Fifty-seventh Legislature - Second Regular Session" },
      { SessionId: 129, Code: "1R", Name: "2025 - Fifty-seventh Legislature - First Regular Session" },
    ],
    "/api/Bill/?billNumber=HCR2051&sessionId=130&legislativeBody=H": {
      BillId: 85540, Number: "HCR2051", DateIntroduced: "2/5/2026", House1stRead: "2026-02-09T12:18:18.587", GovernorAction: null, FinalDisposition: null,
    },
    "/api/BillSponsor/?id=85540": [{ SponsorType: "Prime", Legislator: { FullName: "Michael Carbone" } }],
    "/api/BillStatusOverview/?billNumber=HCR2051&sessionId=130": [
      { DateType: "FIRST", SortedDate: "2026-02-09T12:18:18.587", Body: "H", col2: null, col6: null, col7: null, Action: null },
      { DateType: "_STANDING", SortedDate: "2026-02-09T23:59:59.043", Body: "H", col2: "FMAE", col6: "Federalism, Military Affairs & Elections", col7: "do pass", Action: null },
      { DateType: "_STANDING", SortedDate: "2026-02-09T23:59:59.047", Body: "H", col2: "RULES", col6: "Rules", col7: "constitutional and in proper form", Action: null },
      { DateType: "THIRD", SortedDate: "2026-03-03T16:43:20", Body: "H", col2: "24", col6: "", col7: "Amended", Action: "PASSED" },
      { DateType: "TRANSMIT", SortedDate: "2026-03-03T16:49:00", Body: "S", col2: null, col6: null, col7: null, Action: null },
      { DateType: "_STANDING", SortedDate: "2026-03-09T11:49:58.043", Body: "S", col2: "JUDE", col6: "Judiciary and Elections", col7: "do pass", Action: null },
      { DateType: "SECOND", SortedDate: "2026-03-10T08:21:20.07", Body: "S", col2: null, col6: null, col7: null, Action: null },
    ],
  };
  const fetch = (async (url: string | URL) => {
    const path = String(url).replace("https://apps.azleg.gov", "");
    calls.push(path);
    return new Response(JSON.stringify(path in routes ? routes[path] : null), { status: 200 });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

describe("createArizonaLookup", () => {
  it("finds the bill's real ID, dates, sponsor and committee, trying this year's session then last year's", async () => {
    const { fetch, calls } = fakeAzleg();
    const az = await createArizonaLookup({ fetch })("HCR 2051", 2027);
    expect(az).toEqual({
      billId: 85540,
      url: "https://apps.azleg.gov/BillStatus/BillOverview/85540",
      sessionYear: "2026",
      introducedDate: "2026-02-05",
      sponsors: [{ name: "Michael Carbone", primary: true }],
      committee: "Judiciary and Elections",
      latestAction: "Second read in the Senate",
      latestActionDate: "2026-03-10",
    });
    expect(calls).toContain("/api/Bill/?billNumber=HCR2051&sessionId=131&legislativeBody=H");
  });

  it("returns null for a bill Arizona doesn't have", async () => {
    expect(await createArizonaLookup({ fetch: fakeAzleg().fetch })("HB 9999", 2026)).toBeNull();
  });

  it("words committee results", () => {
    expect(describeAction({ DateType: "_STANDING", SortedDate: null, Body: "H", col2: "FMAE", col6: "Federalism, Military Affairs & Elections", col7: "do pass", Action: null }))
      .toBe("Federalism, Military Affairs & Elections: do pass");
  });
});

describe("Arizona bills from the website backup", () => {
  it("are saved with the legislature's own link and introduction date, not the page's guess or today", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await db.insert(billPages).values({ state: "Arizona", name: "Bill list", url: "https://www.azleg.gov/bills/" });
    await db.insert(ingestCursors).values({ jurisdiction: "Ohio", lastSuccessAt: new Date("2026-12-07T10:00:00Z") });
    const NOW = new Date("2026-12-07T18:00:00Z");
    await runWebsiteCheck({
      db,
      now: () => NOW,
      force: true,
      arizona: createArizonaLookup({ fetch: fakeAzleg().fetch }),
      extract: async () => [
        { number: "HCR 2051", title: "ballot measures; circulators; revenue; disclosure", sponsors: [], introducedDate: null, lastAction: null, lastActionDate: null, link: "https://apps.azleg.gov/BillStatus/BillOverview/85544" },
      ],
    });
    const [row] = await db.select().from(bills);
    expect(row).toMatchObject({
      id: "web:AZ:HCR2051:2026",
      stateUrl: "https://apps.azleg.gov/BillStatus/BillOverview/85540",
      introducedDate: "2026-02-05",
      sponsors: [{ name: "Michael Carbone", primary: true }],
      committee: "Judiciary and Elections",
    });
  });

  it("already saved with the wrong link are corrected", async () => {
    const db = await createTestDb();
    await db.insert(bills).values([
      sampleBill({ id: "web:AZ:HCR2051:2026", jurisdiction: "Arizona", session: "2026", identifier: "HCR 2051", introducedDate: "2026-12-07", source: "web", stateUrl: "https://apps.azleg.gov/BillStatus/BillOverview/85544" }),
      sampleBill({ id: "ocd-bill/az1", jurisdiction: "Arizona", identifier: "HB 2001", source: "openstates", stateUrl: "https://example/keep" }),
    ]);
    const r = await refreshArizonaWebBills({ db, lookup: createArizonaLookup({ fetch: fakeAzleg().fetch }) });
    expect(r).toEqual({ updated: 1, failed: 0 });
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((b) => [b.id, b.stateUrl, b.introducedDate])).toEqual([
      ["ocd-bill/az1", "https://example/keep", expect.any(String)],
      ["web:AZ:HCR2051:2026", "https://apps.azleg.gov/BillStatus/BillOverview/85540", "2026-02-05"],
    ]);
  });
});
