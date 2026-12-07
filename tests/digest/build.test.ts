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
    expect(d.html).toContain(`${APP}/?state=Texas&amp;new=1`);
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

describe("buildDigest meetings section", () => {
  const meetings = [
    { state: "North Carolina", sourceName: "State Board of Elections", title: "State Board Meeting", date: "2026-12-08", time: "9:00 AM", link: "https://ncsbe.gov/m" },
    { state: "Ohio", sourceName: "Cuyahoga County Board of Elections", title: "Board Meeting", date: "2026-12-15", time: null, link: null },
  ];
  it("lists upcoming meetings by date after the bills", () => {
    const d = buildDigest({ bills: [b("x", "Ohio")], lastIngestAt: null, appUrl: APP, meetings });
    expect(d.text.indexOf("Upcoming public meetings")).toBeGreaterThan(d.text.indexOf("HB 1"));
    expect(d.text).toContain("Tue, Dec 8 · 9:00 AM · North Carolina · State Board of Elections: State Board Meeting");
    expect(d.text).toContain("Tue, Dec 15 · Ohio · Cuyahoga County Board of Elections: Board Meeting");
    expect(d.html).toContain('href="https://ncsbe.gov/m"');
    expect(d.html).toContain(`${APP}/meetings`);
  });
  it("still sends meetings in a week with no new bills", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, meetings });
    expect(d.text).toContain("No new election bills were found this week.");
    expect(d.text).toContain("Upcoming public meetings");
  });
  it("labels trainings and deadlines", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, meetings: [{ ...meetings[0], title: "Mail ballot deadline", entryType: "deadline" }] });
    expect(d.text).toMatch(/Deadline: .*Mail ballot deadline/);
  });

  it("omits the section when there are no meetings", () => {
    expect(buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, meetings: [] }).text).not.toContain("Upcoming public meetings");
  });
});

describe("buildDigest notices section", () => {
  const notices = [
    { state: "North Carolina", title: "Full-Time Offices Rule", agency: "State Board of Elections", commentDeadline: "2027-01-04", hearingDate: "2026-12-07", link: "https://ncsbe.gov/r", isNew: false },
    { state: "Iowa", title: "Voter list rule", agency: null, commentDeadline: null, hearingDate: null, link: null, isNew: true },
  ];
  it("lists coming comment deadlines and hearings, even with no new bills", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, notices });
    expect(d.text).toContain("Notices: new this week and deadlines coming up");
    expect(d.text).toContain("NEW Iowa: Voter list rule (no deadline listed)");
    expect(d.text).toContain("Full-Time Offices Rule");
    expect(d.text).toMatch(/Hearing Mon, Dec 7/);
    expect(d.text).toMatch(/Comments due Mon, Jan 4/);
    expect(d.html).toContain(`${APP}/notices`);
    expect(d.html).toContain('href="https://ncsbe.gov/r"');
  });
  it("leaves the section out when nothing is coming up", () => {
    expect(buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, notices: [] }).text).not.toContain("Notices:");
  });
});


describe("notice comment details in the email", () => {
  it("says how to comment when the notice gives an email or form", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, notices: [{
      state: "Ohio", title: "Poll book rule", agency: null, commentDeadline: "2026-12-18", hearingDate: null, link: null, isNew: true,
      commentTime: "5:00 p.m.", commentEmail: "rules@ohiosos.gov", commentUrl: null,
    }] });
    expect(d.text).toContain("Comments due Fri, Dec 18, 5:00 p.m.");
    expect(d.text).toContain("Comment by email rules@ohiosos.gov");
    expect(d.html).toContain('href="mailto:rules@ohiosos.gov"');
  });
});
