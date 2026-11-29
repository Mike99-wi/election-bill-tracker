import { describe, it, expect } from "vitest";
import { buildDigest, type DigestBill } from "@/lib/digest/build";

const APP = "https://bills.example.com";
const b = (id: string, jurisdiction: string, identifier = "HB 1", title = "Ballot rules"): DigestBill => ({
  id, jurisdiction, identifier, title, introducedDate: "2027-01-05",
});

describe("buildDigest", () => {
  it("groups by state alphabetically", () => {
    const d = buildDigest({ bills: [b("ocd-bill/t1", "Texas", "SB 2"), b("ocd-bill/a1", "Arizona", "HB 9", "Drop boxes")], lastIngestAt: null, appUrl: APP });
    expect(d.text.indexOf("Arizona")).toBeLessThan(d.text.indexOf("Texas"));
    expect(d.text).toContain("HB 9");
    expect(d.text).toContain("Drop boxes");
    expect(d.html).toContain(`${APP}/bills/${encodeURIComponent("ocd-bill/a1")}`);
  });

  it("caps at 25 per state", () => {
    const many = Array.from({ length: 30 }, (_, i) => b(`ocd-bill/t${i}`, "Texas", `HB ${i}`));
    const d = buildDigest({ bills: many, lastIngestAt: null, appUrl: APP });
    expect(d.text.match(/HB \d+/g)).toHaveLength(25);
    expect(d.text).toContain("+5 more on the site");
    expect(d.html).toContain(`${APP}/?state=Texas&amp;status=New`);
  });

  it("empty week", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP });
    expect(d.text).toContain("No new election bills were found this week.");
    expect(d.subject).toBe("Election bills: no new bills this week");
  });

  it("footer shows Central time", () => {
    const d = buildDigest({ bills: [], lastIngestAt: new Date("2027-01-11T12:05:00Z"), appUrl: APP });
    expect(d.text).toContain("Jan 11, 2027, 6:05 AM CST");
  });

  it("subject line", () => {
    const d = buildDigest({ bills: Array.from({ length: 12 }, (_, i) => b(`x${i}`, "Ohio")), lastIngestAt: null, appUrl: APP });
    expect(d.subject).toBe("Election bills: 12 new this week");
  });

  it("escapes html in titles", () => {
    const d = buildDigest({ bills: [b("x", "Ohio", "HB 1", "Ballots <script>")], lastIngestAt: null, appUrl: APP });
    expect(d.html).not.toContain("<script>");
  });
});
