import { describe, it, expect } from "vitest";
import { electionTest, isElectionAgendaItem, stripOfficerElections } from "@/lib/filter/election";
import { humanPageUrl } from "@/lib/meetings/feeds";

describe("county-board election check", () => {
  const strict = electionTest([], { strict: true });
  it("ignores a board electing its own officers", () => {
    expect(isElectionAgendaItem("Election of Chair and Vice Chair for calendar year 2027")).toBe(false);
    expect(isElectionAgendaItem("Elect officers of the Redevelopment Agency")).toBe(false);
    expect(isElectionAgendaItem("Annual officer elections")).toBe(false);
    expect(strict("Clark County Redevelopment Agency meeting", "Election of Chair and Vice Chair")).toBe(false);
  });
  it("ignores plain voting on items", () => {
    expect(isElectionAgendaItem("Vote to approve the consent agenda")).toBe(false);
  });
  it("keeps real election business", () => {
    expect(isElectionAgendaItem("Canvass of the vote for the November 3, 2026 General Election")).toBe(true);
    expect(isElectionAgendaItem("Approve polling place locations for 2027")).toBe(true);
    expect(isElectionAgendaItem("Purchase of voting equipment for the Election Department")).toBe(true);
    expect(strict("Board of County Commissioners meeting", "Election of Chair; Canvass of the vote")).toBe(true);
  });
  it("leaves other text alone", () => {
    expect(stripOfficerElections("Special election on bonds")).toBe("Special election on bonds");
  });
});

describe("humanPageUrl", () => {
  it("turns feeds and data addresses into readable pages", () => {
    expect(humanPageUrl("https://www.dallascountyvotes.org/category/news-announcements/ec/feed/")).toBe("https://www.dallascountyvotes.org/category/news-announcements/ec/");
    expect(humanPageUrl("https://www.buckscounty.gov/RSSFeed.aspx?ModID=58&CID=Board-of-Elections-Meetings-and-Events-49")).toBe("https://www.buckscounty.gov/calendar.aspx?CID=49");
    expect(humanPageUrl("https://www.bexar.org/RSSFeed.aspx?ModID=65&CID=Elections-Board-and-Canvass-Agendas-3")).toBe("https://www.bexar.org/AgendaCenter");
    const fr = humanPageUrl("https://www.federalregister.gov/api/v1/documents.json?conditions%5Bagencies%5D%5B%5D=federal-election-commission&fields%5B%5D=title&per_page=20");
    expect(fr.startsWith("https://www.federalregister.gov/documents/search?")).toBe(true);
    expect(decodeURIComponent(fr)).toContain("conditions[agencies][]=federal-election-commission");
    expect(decodeURIComponent(fr)).not.toContain("fields");
    expect(humanPageUrl("https://www.wake.gov/x")).toBe("https://www.wake.gov/x");
  });
});

describe("county-board election administration items", () => {
  const keep = [
    "Approve agreement with Hart InterCivic for replacement tabulators, $2,450,000",
    "Authorize purchase of electronic poll books from KnowInk",
    "Accept HAVA election security grant",
    "Budget amendment for the Elections Department to lease ballot-marking devices",
    "Approve contract with Election Systems & Software (ES&S) for ballot printing",
    "Appoint members to the Board of Elections",
    "Approve vote center locations for the March primary",
    "Registrar of Voters staffing request",
  ];
  for (const t of keep) it(`keeps: ${t}`, () => expect(isElectionAgendaItem(t)).toBe(true));
  const drop = [
    "Election of Chair and Vice Chair",
    "Approve purchase of road salt",
    "Vote to approve consent agenda",
    "Redevelopment Agency budget amendment",
  ];
  for (const t of drop) it(`drops: ${t}`, () => expect(isElectionAgendaItem(t)).toBe(false));
});

describe("Washoe Dec 2026 examples", () => {
  it("ignores officer elections with an acronym", () => {
    expect(isElectionAgendaItem("ELECTION OF LEPC VICE CHAIR AND AT-LARGE POSITIONS")).toBe(false);
  });
  it("counts approval of canvass minutes", () => {
    expect(isElectionAgendaItem("Approval of minutes for the Board of County Commissioners' regular meetings of November 10, 2026, and November 17, 2026, and the Canvass meeting of November 13, 2026. Clerk.")).toBe(true);
  });
  it("still keeps real election business", () => {
    expect(isElectionAgendaItem("Canvass of the vote for the November 3, 2026 General Election")).toBe(true);
    expect(isElectionAgendaItem("Approve contract with Dominion Voting Systems for tabulators")).toBe(true);
  });
});
