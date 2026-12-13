import { describe, it, expect } from "vitest";
import { datesInText, isFeedUrl, legistarTarget, readLegistar, readRss } from "@/lib/meetings/feeds";
import { createMeetingReader } from "@/lib/meetings/reader";

const TODAY = new Date("2026-12-07T16:00:00Z");
const xml = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>${items}</channel></rss>`;
const fakeFetch = (routes: Record<string, () => Response>) => {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(String(url));
    const hit = Object.entries(routes).find(([k]) => String(url).includes(k));
    return hit ? hit[1]() : new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
  return { f, calls };
};

describe("feed detection", () => {
  it("recognizes feeds and Legistar boards", () => {
    expect(isFeedUrl("https://www.buckscounty.gov/RSSFeed.aspx?ModID=58&CID=Board-49")).toBe(true);
    expect(isFeedUrl("https://votehamiltoncountyohio.gov/category/board-meeting-notices/feed/")).toBe(true);
    expect(isFeedUrl("https://www.wake.gov/departments-government/board-elections")).toBe(false);
    expect(legistarTarget("https://milwaukee.legistar.com/DepartmentDetail.aspx?ID=2038&GUID=x")).toEqual({ client: "milwaukee", bodyId: 2038 });
    expect(legistarTarget("https://washoe-nv.legistar.com/Calendar.aspx")).toEqual({ client: "washoe-nv", bodyId: null });
    expect(legistarTarget("https://example.gov/Calendar.aspx")).toBeNull();
  });
});

describe("datesInText", () => {
  it("finds single and grouped dates", () => {
    expect(datesInText("December 2, 2026 Board Meeting Notice")).toEqual(["2026-12-02"]);
    expect(datesInText("November 17 & 19, 2026 Board Meeting Notice-Revised")).toEqual(["2026-11-17", "2026-11-19"]);
    expect(datesInText("Meeting on Dec. 10, 2026 and 1/5/2027")).toEqual(["2026-12-10", "2027-01-05"]);
    expect(datesInText("Board meeting notice")).toEqual([]);
  });
});

describe("readRss", () => {
  it("uses the meeting date in the title, not the post date, and tidies the title", async () => {
    const { f } = fakeFetch({
      "feed": () => new Response(xml(`
        <item><title>December 2, 2026 Board Meeting Notice</title><link>https://boe.example/dec-2</link>
          <pubDate>Tue, 01 Dec 2026 14:52:44 +0000</pubDate><description><![CDATA[NOTICE OF SPECIAL MEETING at 9:00 a.m. in Room 1]]></description></item>
        <item><title>November 17 &#038; 19, 2026 Board Meeting Notice-Revised</title><link>https://boe.example/nov</link><description>x</description></item>
        <item><title>Board meeting cancelled December 9, 2026</title><link>https://boe.example/c</link></item>
        <item><title>Office holiday schedule</title><link>https://boe.example/h</link><description>No date here</description></item>`)),
    });
    const out = await readRss("https://boe.example/category/notices/feed/", { fetch: f });
    expect(out.map((m) => [m.title, m.date, m.time, m.detailUrl])).toEqual([
      ["Board Meeting Notice", "2026-12-02", "9:00 a.m.", "https://boe.example/dec-2"],
      ["Board Meeting Notice-Revised", "2026-11-17", null, "https://boe.example/nov"],
      ["Board Meeting Notice-Revised", "2026-11-19", null, "https://boe.example/nov"],
    ]);
  });

  it("reads CivicPlus calendar event fields", async () => {
    const { f } = fakeFetch({
      "RSSFeed": () => new Response(xml(`<item><title>Board of Elections Meeting</title><link>https://county.example/Calendar.aspx?EID=1</link>
        <calendarEvent:EventDates>January 14, 2027</calendarEvent:EventDates><calendarEvent:EventTimes>10:00 AM - 11:00 AM</calendarEvent:EventTimes>
        <calendarEvent:Location>Administration Building</calendarEvent:Location></item>`)),
    });
    const [m] = await readRss("https://county.example/RSSFeed.aspx?ModID=58&CID=49", { fetch: f });
    expect(m).toMatchObject({ title: "Board of Elections Meeting", date: "2027-01-14", time: "10:00 AM - 11:00 AM", location: "Administration Building" });
  });

  it("says so when the address isn't a feed", async () => {
    const { f } = fakeFetch({ "feed": () => new Response("<html>hi</html>") });
    await expect(readRss("https://x.example/feed/", { fetch: f })).rejects.toThrow("isn't an RSS feed");
  });
});

describe("readLegistar", () => {
  it("lists a board's events and, for county commissions, the election items on each agenda", async () => {
    const { f, calls } = fakeFetch({
      "/events?": () => Response.json([
        { EventId: 7, EventBodyName: "Board of County Commissioners", EventDate: "2026-12-15T00:00:00", EventTime: "9:00 AM", EventLocation: "Commission Chambers",
          EventAgendaFile: "https://x/agenda.pdf", EventInSiteURL: "https://clark.legistar.com/MeetingDetail.aspx?ID=7", EventComment: null },
        { EventId: 8, EventBodyName: "Zoning Commission", EventDate: "2026-12-16T00:00:00", EventTime: null, EventLocation: null,
          EventAgendaFile: null, EventInSiteURL: null, EventComment: "CANCELLED" },
      ]),
      "/events/7/eventitems": () => Response.json([{ EventItemTitle: "Approve canvass of the vote for the General Election" }, { EventItemTitle: "Road paving contract" }]),
    });
    const out = await readLegistar({ client: "clark", bodyId: null }, TODAY, { fetch: f, agendaItems: true });
    expect(out).toEqual([{
      title: "Board of County Commissioners meeting", date: "2026-12-15", time: "9:00 AM", location: "Commission Chambers",
      agendaUrl: "https://x/agenda.pdf", detailUrl: "https://clark.legistar.com/MeetingDetail.aspx?ID=7",
      electionItems: "Approve canvass of the vote for the General Election", entryType: "meeting",
    }]);
    expect(calls[0]).toContain("webapi.legistar.com/v1/clark/events");
  });

  it("filters to one board when the page is a board's own page", async () => {
    const { f, calls } = fakeFetch({ "/events?": () => Response.json([]) });
    await readLegistar({ client: "milwaukee", bodyId: 2038 }, TODAY, { fetch: f, agendaItems: false });
    expect(decodeURIComponent(calls[0])).toContain("EventBodyId eq 2038");
  });
});

describe("createMeetingReader", () => {
  it("reads feeds without Firecrawl, and falls back to Firecrawl when Legistar is down", async () => {
    const { f, calls } = fakeFetch({
      "webapi.legistar.com": () => new Response("db timeout", { status: 500 }),
      "api.firecrawl.dev": () => Response.json({ data: { json: { meetings: [] }, markdown: "" } }),
      "/feed/": () => new Response(xml("")),
    });
    const read = createMeetingReader({ firecrawlKey: "k", fetch: f });
    expect(await read({ name: "Hamilton", url: "https://boe.example/feed/", kind: "election" }, TODAY)).toEqual([]);
    expect(calls.some((c) => c.includes("firecrawl"))).toBe(false);
    // First failure: no paid fallback read.
    await expect(read({ name: "Clark", url: "https://clark.legistar.com/Calendar.aspx", kind: "general" }, TODAY)).rejects.toThrow("tried again next weekday");
    expect(calls.some((c) => c.includes("firecrawl"))).toBe(false);
    // Failed last time too: now the calendar page is read.
    await read({ name: "Clark", url: "https://clark.legistar.com/Calendar.aspx", kind: "general", fallback: true }, TODAY);
    expect(calls.at(-1)).toContain("api.firecrawl.dev");
  });

  it("says Legistar is down when both the feed and the page fail", async () => {
    const { f } = fakeFetch({
      "webapi.legistar.com": () => new Response("<Error>SQL Server ... The wait operation timed out</Error>", { status: 500 }),
      "api.firecrawl.dev": () => new Response('{"error":"ERR_EMPTY_RESPONSE"}', { status: 500 }),
    });
    const read = createMeetingReader({ firecrawlKey: "k", fetch: f });
    await expect(read({ name: "Pima", url: "https://pima.legistar.com/Calendar.aspx", kind: "general", fallback: true }, TODAY))
      .rejects.toThrow(/Legistar's data feed isn't working right now \(Legistar 500: its database timed out\).*also failed/);
  });

  it("still reads feeds with no Firecrawl key", async () => {
    const { f } = fakeFetch({ "/feed/": () => new Response(xml("")) });
    const read = createMeetingReader({ firecrawlKey: null, fetch: f });
    await expect(read({ name: "H", url: "https://boe.example/feed/", kind: "election" }, TODAY)).resolves.toEqual([]);
    await expect(read({ name: "W", url: "https://www.wake.gov/x", kind: "election" }, TODAY)).rejects.toThrow("FIRECRAWL_API_KEY");
  });
});
