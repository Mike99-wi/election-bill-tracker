import { describe, it, expect } from "vitest";
import { buildDigest, type DigestBill, type DigestMeeting, type DigestNotice } from "@/lib/digest/build";

const APP = "https://bills.example.com";
const NOW = new Date("2026-12-14T15:00:00Z");
const b = (id: string, jurisdiction: string, identifier = "HB 1", title = "Ballot rules"): DigestBill => ({
  id, jurisdiction, identifier, title, introducedDate: "2027-01-05",
});
const mtg = (state: string, title: string, date = "2026-12-16", extra: Partial<DigestMeeting> = {}): DigestMeeting => ({
  state, sourceName: `${state} Board`, title, date, time: null, link: null, ...extra,
});
const notice = (state: string, title: string, extra: Partial<DigestNotice> = {}): DigestNotice => ({
  state, title, agency: null, commentDeadline: null, hearingDate: null, link: null, isNew: true, ...extra,
});

describe("buildDigest layout", () => {
  it("has a branded subject with counts and the week", () => {
    const d = buildDigest({ bills: [b("1", "Ohio"), b("2", "Ohio", "HB 2")], meetings: [mtg("Ohio", "Board Meeting")], lastIngestAt: null, appUrl: APP, now: NOW });
    expect(d.subject).toBe("State Election Monitor: 2 new bills, 1 meeting (week of Dec 14)");
    expect(d.html).toContain("State Election Monitor");
    expect(d.text).toContain("This week: 2 new bills · 1 meeting in the next 14 days · 0 comment deadlines");
  });

  it("says no new bills in the subject when there are none", () => {
    expect(buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, now: NOW }).subject).toBe("State Election Monitor: no new bills, 0 meetings (week of Dec 14)");
  });

  it("lists all ten focus states in the at-a-glance table, busiest first", () => {
    const d = buildDigest({ bills: [b("1", "Iowa"), b("2", "Iowa", "HB 2"), b("3", "Ohio")], lastIngestAt: null, appUrl: APP, now: NOW });
    const glance = d.text.slice(d.text.indexOf("At a glance"), d.text.indexOf("── "));
    for (const s of ["Wisconsin", "Michigan", "Pennsylvania", "Texas", "North Carolina", "Arizona", "Nevada", "Ohio", "Iowa", "Alaska"]) expect(glance).toContain(s);
    expect(glance.indexOf("Iowa")).toBeLessThan(glance.indexOf("Ohio"));
    expect(glance.indexOf("Ohio")).toBeLessThan(glance.indexOf("Wisconsin"));
  });

  it("groups each focus state's bills, meetings and notices together, and skips quiet states", () => {
    const d = buildDigest({
      bills: [b("1", "Pennsylvania", "SB 845", "Pre-canvass")],
      meetings: [mtg("Pennsylvania", "Board of Elections Meeting")],
      notices: [notice("Pennsylvania", "Ballot design rule", { commentDeadline: "2027-01-05", agency: "Dept. of State" })],
      lastIngestAt: null, appUrl: APP, now: NOW,
    });
    const pa = d.text.slice(d.text.indexOf("── PENNSYLVANIA ──"));
    expect(pa).toContain("SB 845 - Pre-canvass");
    expect(pa).toContain("Board of Elections Meeting");
    expect(pa).toContain("NEW Dept. of State: Ballot design rule (Comments due Tue, Jan 5)");
    expect(d.text).not.toContain("── WISCONSIN ──");
    expect(d.html).toContain(`${APP}/bills/1`);
  });

  it("caps bills at 5, meetings and notices at 3, with links for the rest", () => {
    const d = buildDigest({
      bills: Array.from({ length: 8 }, (_, i) => b(`t${i}`, "Texas", `HB ${i}`)),
      meetings: Array.from({ length: 5 }, (_, i) => mtg("Texas", `Meeting ${i}`, `2026-12-1${i + 5}`)),
      notices: Array.from({ length: 4 }, (_, i) => notice("Texas", `Notice ${i}`)),
      lastIngestAt: null, appUrl: APP, now: NOW,
    });
    expect(d.text.match(/HB \d+ -/g)).toHaveLength(5);
    expect(d.text).toContain(`+3 more on the site: ${APP}/?state=Texas&new=1`);
    expect(d.text).toContain(`+2 more on the site: ${APP}/meetings?state=Texas`);
    expect(d.text).toContain(`+1 more on the site: ${APP}/notices?state=Texas`);
  });

  it("puts non-focus states and federal on one line each", () => {
    const d = buildDigest({
      bills: [b("g", "Georgia"), b("g2", "Georgia", "HB 2")],
      meetings: [mtg("Federal", "Public Meeting", "2026-12-17", { sourceName: "EAC" })],
      lastIngestAt: null, appUrl: APP, now: NOW,
    });
    expect(d.text).toContain("Other states: Georgia 2 bills");
    expect(d.text).toContain("Federal: EAC: Public Meeting, Thu, Dec 17");
    expect(d.text).not.toContain("── GEORGIA ──");
  });

  it("says how to comment and keeps notice deadlines", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, now: NOW, notices: [notice("Ohio", "Poll book rule", {
      commentDeadline: "2026-12-18", commentTime: "5:00 p.m.", commentEmail: "rules@ohiosos.gov",
    })] });
    expect(d.text).toContain("Comments due Fri, Dec 18, 5:00 p.m.");
    expect(d.text).toContain("Comment by email rules@ohiosos.gov");
    expect(d.html).toContain('href="mailto:rules@ohiosos.gov"');
  });

  it("labels deadlines and trainings in meetings", () => {
    const d = buildDigest({ bills: [], lastIngestAt: null, appUrl: APP, now: NOW, meetings: [mtg("Ohio", "Mail ballot deadline", "2026-12-16", { entryType: "deadline" })] });
    expect(d.text).toMatch(/Deadline: .*Mail ballot deadline/);
  });

  it("handles an empty week and shows the last check in Central time", () => {
    const d = buildDigest({ bills: [], lastIngestAt: new Date("2027-01-11T12:05:00Z"), appUrl: APP, now: NOW });
    expect(d.text).toContain("Nothing new this week");
    expect(d.text).toContain("Jan 11, 2027, 6:05 AM CST");
  });

  it("escapes html in titles", () => {
    const d = buildDigest({ bills: [b("x", "Ohio", "HB 1", "Ballots <script>")], lastIngestAt: null, appUrl: APP, now: NOW });
    expect(d.html).not.toContain("<script>");
  });
});
