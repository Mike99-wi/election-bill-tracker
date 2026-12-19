import { describe, it, expect, vi } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { bills } from "@/db/schema";
import { getBill, listBills } from "@/lib/bills/query";
import { ensureBillDetails, legiscanDetails } from "@/lib/bills/details";
import { setFavorite } from "@/lib/bills/update";
import { normalizeBill } from "@/lib/openstates/normalize";
import { partyCode, partyTally, sponsorLabel, chamberLabel } from "@/lib/bills/present";
import { normalizeLegiscanBill } from "@/lib/legiscan/normalize";
import type { OSBill } from "@/lib/openstates/types";

const raw: Pick<OSBill, "sponsorships" | "actions"> = {
  sponsorships: [
    { name: "Amato", primary: true, person: { name: "Carmen F. Amato, Jr.", party: "Republican" } },
    { name: "Smith", primary: false, person: null },
    { name: "Lee", primary: false, person: { party: "Democratic" } },
  ],
  actions: [
    { date: "2026-12-20", description: "Referred to Senate State Government Committee", organization: { classification: "upper" } },
    { date: "2026-12-18T00:00:00", description: "Introduced", organization: { classification: "upper" } },
    { date: "2027-01-05", description: "Approved by the Governor", organization: { classification: "executive" } },
  ],
};

describe("sponsor parties and action history", () => {
  it("normalizeBill keeps party and sorts actions oldest first", () => {
    const b = normalizeBill({ ...(raw as OSBill), id: "x", session: "1", jurisdiction: { name: "New Jersey" }, identifier: "S 1", title: "t", created_at: "2026-12-18", updated_at: "2026-12-18", openstates_url: "u" });
    expect(b.sponsors).toEqual([
      { name: "Amato", primary: true, party: "Republican" },
      { name: "Smith", primary: false },
      { name: "Lee", primary: false, party: "Democratic" },
    ]);
    expect(b.actions.map((a) => [a.date, a.chamber])).toEqual([["2026-12-18", "upper"], ["2026-12-20", "upper"], ["2027-01-05", "executive"]]);
  });

  it("labels parties and chambers", () => {
    expect(partyCode("Republican")).toBe("R");
    expect(partyCode("Democratic-Farmer-Labor")).toBe("DFL");
    expect(partyCode("Working Families")).toBe("Working Families");
    expect(sponsorLabel({ name: "Lee", primary: false, party: "Democratic" })).toBe("Lee (D)");
    expect(sponsorLabel({ name: "Smith", primary: false })).toBe("Smith");
    expect(partyTally([{ name: "a", primary: true, party: "R" }, { name: "b", primary: false, party: "Republican" }, { name: "c", primary: false, party: "D" }])).toBe("2 R, 1 D");
    expect(partyTally([{ name: "a", primary: true }])).toBeNull();
    expect(chamberLabel("lower", "New Jersey")).toBe("Assembly");
    expect(chamberLabel("lower", "Ohio")).toBe("House");
    expect(chamberLabel("upper", "Ohio")).toBe("Senate");
  });

  it("LegiScan bills keep party and history", () => {
    const b = normalizeLegiscanBill(
      { bill_id: 1, bill_number: "HB1", state: "OH", title: "Ballots", sponsors: [{ name: "Jones", sponsor_type_id: 1, party: "R" }], history: [{ date: "2027-01-02", action: "Introduced", chamber: "H" }] },
      "2027-01-03",
    );
    expect(b.sponsors).toEqual([{ name: "Jones", primary: true, party: "R" }]);
    expect(b.actions).toEqual([{ date: "2027-01-02", description: "Introduced", chamber: "lower" }]);
  });

  it("loads history once for bills saved without it, and saves it", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "ocd-bill/1", sponsors: [{ name: "Amato", primary: true }] }));
    const details = { actions: [{ date: "2027-01-05", description: "Introduced" }], sponsors: [{ name: "Carmen Amato", primary: true, party: "R" }], summary: "Lets police near polls." };
    const fetcher = vi.fn().mockResolvedValue(details);
    const bill = await ensureBillDetails(db, (await getBill(db, "ocd-bill/1"))!, fetcher);
    expect(bill.actions).toHaveLength(1);
    expect(bill.sponsors[0].party).toBe("R");
    const saved = (await getBill(db, "ocd-bill/1"))!;
    expect(saved.actions).toHaveLength(1);
    expect(saved.abstract).toBe("Lets police near polls.");
    await ensureBillDetails(db, saved, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("shows the bill as saved when the lookup fails", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "ocd-bill/1" }));
    const bill = await ensureBillDetails(db, (await getBill(db, "ocd-bill/1"))!, vi.fn().mockRejectedValue(new Error("timeout")));
    expect(bill.actions).toBeNull();
  });

  it("finds the same bill in LegiScan, skipping one from an older session", async () => {
    const db = await createTestDb();
    await db.insert(bills).values(sampleBill({ id: "ocd-bill/1", jurisdiction: "Ohio", identifier: "HB 1", introducedDate: "2027-01-05" }));
    const client = {
      masterList: vi.fn(),
      findBill: vi.fn().mockResolvedValue([{ bill_id: 9, bill_number: "HB1" }, { bill_id: 8, bill_number: "HB1" }, { bill_id: 7, bill_number: "HB10" }]),
      getBill: vi.fn(async (id: number) => ({
        bill_id: id, bill_number: "HB1", state: "OH", title: "Election bill",
        sponsors: [{ name: "Jones", sponsor_type_id: 1, party: "R" }],
        history: id === 9 ? [{ date: "2023-02-01", action: "Introduced" }] : [{ date: "2027-01-05", action: "Introduced", chamber: "H" }],
      })),
    };
    const fetch = legiscanDetails(client, () => "2027-01-06");
    const d = await fetch((await getBill(db, "ocd-bill/1"))!);
    expect(client.findBill).toHaveBeenCalledWith("OH", "HB1");
    expect(d?.actions).toEqual([{ date: "2027-01-05", description: "Introduced", chamber: "lower" }]);
    expect(d?.sponsors[0].party).toBe("R");
  });
});

describe("favorites", () => {
  it("stars a bill and filters to favorites", async () => {
    const db = await createTestDb();
    await db.insert(bills).values([sampleBill({ id: "a" }), sampleBill({ id: "b", identifier: "HB 2" })]);
    await setFavorite(db, "b", true);
    const all = await listBills(db, {});
    expect(all.favorites).toBe(1);
    expect((await listBills(db, { favoritesOnly: true })).rows.map((r) => r.id)).toEqual(["b"]);
    await setFavorite(db, "b", false);
    expect((await listBills(db, { favoritesOnly: true })).rows).toEqual([]);
    await expect(setFavorite(db, "missing", true)).rejects.toThrow();
  });
});
