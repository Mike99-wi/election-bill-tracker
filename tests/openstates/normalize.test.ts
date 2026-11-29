import { describe, it, expect } from "vitest";
import { normalizeBill } from "@/lib/openstates/normalize";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import full from "../fixtures/bill-full.json";
import sparse from "../fixtures/bill-sparse.json";
import type { OSBill } from "@/lib/openstates/types";

describe("normalizeBill", () => {
  it("normalizes full bill", () => {
    const b = normalizeBill(full as OSBill);
    expect(b.id).toBe("ocd-bill/aaaa-1111");
    expect(b.jurisdiction).toBe("Texas");
    expect(b.identifier).toBe("HB 1442");
    expect(b.abstract).toBe("Changes ID rules for mail ballots.");
    expect(b.subjects).toEqual(["Elections"]);
    expect(b.sponsors).toEqual([
      { name: "Rep. Alvarez", primary: true },
      { name: "Rep. Brown", primary: false },
    ]);
    expect(b.introducedDate).toBe("2026-11-12");
    expect(b.latestAction).toBe("Referred to State Affairs");
    expect(b.latestActionDate).toBe("2026-11-19");
    expect(b.stateUrl).toBe("https://capitol.texas.gov/BillLookup/History.aspx?LegSess=89R&Bill=HB1442");
    expect(b.textUrl).toBe("https://capitol.texas.gov/tlodocs/89R/billtext/pdf/HB01442E.pdf");
    expect(b.committee).toBe("State Affairs");
  });

  it("uses related committee entity when present", () => {
    const raw = { ...(full as OSBill), actions: (full as OSBill).actions!.slice(0, 2) };
    expect(normalizeBill(raw).committee).toBe("House Elections");
  });

  it("handles sparse bill", () => {
    const b = normalizeBill(sparse as OSBill);
    expect(b.abstract).toBeNull();
    expect(b.sponsors).toEqual([]);
    expect(b.subjects).toEqual([]);
    expect(b.stateUrl).toBeNull();
    expect(b.textUrl).toBeNull();
    expect(b.committee).toBeNull();
    expect(b.latestAction).toBeNull();
    expect(b.latestActionDate).toBeNull();
    expect(b.introducedDate).toBe("2026-11-15");
  });

  it("JURISDICTIONS has 51 entries including District of Columbia", () => {
    expect(JURISDICTIONS).toHaveLength(51);
    expect(JURISDICTIONS).toContain("District of Columbia");
    expect(new Set(JURISDICTIONS).size).toBe(51);
  });
});
