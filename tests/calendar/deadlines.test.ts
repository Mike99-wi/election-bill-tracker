import { describe, it, expect } from "vitest";
import { calendarEvents, ELECTIONS, IRREGULARITIES, CATEGORIES } from "@/lib/calendar/deadlines";

const events = calendarEvents();
const find = (state: string, titleStart: string, election?: string) =>
  events.filter((e) => e.state === state && e.title.startsWith(titleStart) && (!election || e.title.includes(election)));

describe("statutory calendar", () => {
  it("puts election days on the right dates", () => {
    const byState = (s: string) => ELECTIONS.filter((e) => e.state === s).map((e) => e.date);
    expect(byState("Wisconsin")).toEqual(["2027-02-16", "2027-04-06", "2028-02-15", "2028-04-04", "2028-08-08", "2028-11-07"]);
    expect(byState("Michigan")).toEqual(["2027-05-04", "2027-11-02", "2028-02-22", "2028-08-08", "2028-11-07"]);
    expect(byState("Pennsylvania")).toEqual(["2027-05-18", "2027-11-02", "2028-04-25", "2028-11-07"]);
    expect(byState("Texas")).toEqual(["2027-05-01", "2027-11-02", "2028-03-07", "2028-05-23", "2028-11-07"]);
    expect(byState("Arizona")).toEqual(["2028-03-21", "2028-08-01", "2028-11-07"]);
    expect(byState("Nevada")).toEqual(["2028-02-01", "2028-06-13", "2028-11-07"]);
    expect(byState("Ohio")).toEqual(["2027-05-04", "2027-11-02", "2028-03-21", "2028-11-07"]);
    expect(byState("Iowa")).toEqual(["2027-11-02", "2028-06-06", "2028-11-07"]);
    expect(byState("Alaska")).toEqual(["2028-08-15", "2028-11-07"]);
    expect(byState("North Carolina")).toEqual(["2027-11-02", "2028-03-07", "2028-11-07"]);
  });

  it("computes deadlines from the statute rules", () => {
    expect(find("Texas", "Primary filing deadline")[0].date).toBe("2027-12-13");
    expect(find("Ohio", "Declarations of candidacy", "Mar 21, 2028")[0].date).toBe("2027-12-22");
    expect(find("North Carolina", "Precinct officials appointed")[0].date).toBe("2027-08-17");
    const ncFiling = find("North Carolina", "Candidate filing period")[0];
    expect([ncFiling.date, ncFiling.endDate]).toEqual(["2027-12-06", "2027-12-17"]);
    expect(find("Michigan", "Partisan nominating petitions")[0].date).toBe("2028-04-25");
    expect(find("Michigan", "County canvass complete", "Nov 7, 2028")[0].date).toBe("2028-11-21");
    expect(find("Michigan", "Public accuracy test", "Nov 7, 2028")[0].date).toBe("2028-10-23");
    expect(find("Arizona", "County canvass", "Nov 7, 2028")[0].date).toBe("2028-11-23");
    expect(find("Arizona", "Statewide canvass", "Nov 7, 2028")[0].date).toBe("2028-11-27");
    const azFiling = find("Arizona", "Nomination papers")[0];
    expect([azFiling.date, azFiling.endDate]).toEqual(["2028-03-04", "2028-04-03"]);
    expect(find("North Carolina", "Absentee and photo ID cure", "Nov 7, 2028")[0].date).toBe("2028-11-13");
    expect(find("North Carolina", "State Board canvass")[0].date).toBe("2028-11-28");
    expect(find("Nevada", "Supreme Court canvass")[0].date).toBe("2028-11-28");
    const nvLa = find("Nevada", "Voting system tests", "Nov 7, 2028")[0];
    expect([nvLa.date, nvLa.endDate]).toEqual(["2028-10-07", "2028-10-20"]);
    expect(find("Wisconsin", "State certification", "Nov 7, 2028")[0].date).toBe("2028-11-28");
    expect(find("Wisconsin", "State certification", "Aug 8, 2028")[0].date).toBe("2028-08-23");
    expect(find("Iowa", "Nomination papers")[0].endDate).toBe("2028-03-17");
    expect(find("Ohio", "Observer appointments due", "Nov 7, 2028")[0].date).toBe("2028-10-27");
    expect(find("Arizona", "Party designations of election judges", "Nov 7, 2028")[0].date).toBe("2028-08-09");
    expect(find("Arizona", "Party designations of election judges", "Aug 1, 2028")[0].date).toBe("2028-05-03");
    expect(find("Arizona", "Election boards appointed", "Nov 7, 2028")[0].date).toBe("2028-10-18");
  });

  it("gives every event a known category and a statute citation, sorted by date", () => {
    const keys = new Set<string>(CATEGORIES.map((c) => c.key));
    for (const e of events) {
      expect(keys.has(e.category)).toBe(true);
      if (e.category !== "election") expect(e.cite && e.url).toBeTruthy();
    }
    expect(events.map((e) => e.date)).toEqual([...events.map((e) => e.date)].sort());
    expect(IRREGULARITIES.some((i) => i.state === "Pennsylvania" && i.category === "observers")).toBe(true);
  });
});
