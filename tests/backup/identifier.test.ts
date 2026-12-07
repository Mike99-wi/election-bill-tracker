import { describe, it, expect } from "vitest";
import { identifierKey, spacedIdentifier, sameBill } from "@/lib/bills/identifier";
import { pageUrl } from "@/lib/backup/pages";

describe("bill numbers", () => {
  it("treats spacing, dots and leading zeros as the same bill", () => {
    expect(identifierKey("HB 12")).toBe("HB12");
    expect(identifierKey("HB0012")).toBe("HB12");
    expect(identifierKey("H.B. 12")).toBe("HB12");
    expect(identifierKey("sb 5")).toBe("SB5");
    expect(identifierKey("HB 120")).not.toBe(identifierKey("HB 12"));
  });
  it("spaces LegiScan-style numbers", () => {
    expect(spacedIdentifier("HB123")).toBe("HB 123");
    expect(spacedIdentifier("SB0007")).toBe("SB 7");
    expect(spacedIdentifier("HJR A")).toBe("HJR A");
  });
  it("matches only within the same state and session window", () => {
    const a = { jurisdiction: "Ohio", identifier: "HB 1", introducedDate: "2027-01-10" };
    expect(sameBill(a, { jurisdiction: "Ohio", identifier: "HB1", introducedDate: "2027-02-01" })).toBe(true);
    expect(sameBill(a, { jurisdiction: "Iowa", identifier: "HB1", introducedDate: "2027-02-01" })).toBe(false);
    expect(sameBill(a, { jurisdiction: "Ohio", identifier: "HB1", introducedDate: "2029-01-10" })).toBe(false);
  });
});

describe("pageUrl", () => {
  it("fills in the year and the session's first year", () => {
    expect(pageUrl("https://x/{oddyear}/a?y={year}", new Date("2028-03-01T00:00:00Z"))).toBe("https://x/2027/a?y=2028");
    expect(pageUrl("https://x/{oddyear}", new Date("2027-03-01T00:00:00Z"))).toBe("https://x/2027");
  });
});
