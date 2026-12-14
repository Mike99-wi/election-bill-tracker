import { describe, it, expect } from "vitest";
import { createExtractor, FirecrawlError } from "@/lib/meetings/firecrawl";

const ok = (json: unknown) =>
  new Response(JSON.stringify({ success: true, data: { json, metadata: {} } }), { status: 200 });

function harness(responses: (() => Response)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return responses.shift()!();
  }) as typeof globalThis.fetch;
  return { calls, extract: createExtractor({ apiKey: "FC", fetch }) };
}

const source = { name: "Ohio Ballot Board", url: "https://example.gov/meetings", kind: "certification" as const };

describe("firecrawl meeting extraction", () => {
  it("sends a JSON-extraction scrape and returns cleaned meetings", async () => {
    const h = harness([
      () =>
        ok({
          meetings: [
            { title: "Regular Meeting", date: "2026-12-08", time: "9:30 AM", location: "1803 Superior Ave", agendaUrl: "https://example.gov/a.pdf", detailUrl: null, electionItems: null },
            { title: "Bad date", date: "sometime soon" },
            { title: "  ", date: "2026-12-09" },
          ],
        }),
    ]);
    const out = await h.extract(source, new Date("2026-11-29T12:00:00Z"));
    expect(h.calls[0].url).toBe("https://api.firecrawl.dev/v2/scrape");
    expect(new Headers(h.calls[0].init.headers).get("Authorization")).toBe("Bearer FC");
    const body = JSON.parse(String(h.calls[0].init.body));
    expect(body.url).toBe("https://example.gov/meetings");
    expect(body.formats[0].type).toBe("json");
    expect(body.formats[0].schema.properties.meetings.type).toBe("array");
    expect(body.formats[0].prompt).toContain("Ohio Ballot Board");
    expect(body.formats[0].prompt).toContain("2026-11-29");
    expect(out).toEqual([
      { title: "Regular Meeting", date: "2026-12-08", time: "9:30 AM", location: "1803 Superior Ave", agendaUrl: "https://example.gov/a.pdf", detailUrl: null, electionItems: null },
    ]);
  });

  it("asks general county boards for election agenda items only", async () => {
    const h = harness([() => ok({ meetings: [] })]);
    await h.extract({ ...source, kind: "general" }, new Date("2026-11-29T12:00:00Z"));
    const prompt = JSON.parse(String(h.calls[0].init.body)).formats[0].prompt;
    expect(prompt).toMatch(/election/i);
    expect(prompt).toMatch(/electionItems/);
  });

  it("drops non-http links", async () => {
    const h = harness([() => ok({ meetings: [{ title: "M", date: "2026-12-01", agendaUrl: "javascript:alert(1)", detailUrl: "/relative" }] })]);
    const [m] = await h.extract(source, new Date("2026-11-29T12:00:00Z"));
    expect(m.agendaUrl).toBeNull();
    expect(m.detailUrl).toBe("https://example.gov/relative");
  });

  it("throws FirecrawlError on failure", async () => {
    const h = harness([() => new Response("rate limited", { status: 429 })]);
    const err = await h.extract(source, new Date()).catch((e) => e);
    expect(err).toBeInstanceOf(FirecrawlError);
    expect(err.status).toBe(429);
  });
});

describe("entry type", () => {
  it("drops entries Firecrawl marks other", async () => {
    const { createExtractor } = await import("@/lib/meetings/firecrawl");
    const fetch = async () =>
      new Response(JSON.stringify({ success: true, data: { json: { meetings: [
        { title: "Regular Meeting", date: "2026-12-08", entryType: "meeting" },
        { title: "Holiday hours", date: "2026-12-09", entryType: "other" },
        { title: "Poll worker class", date: "2026-12-10", entryType: "other" },
        { title: "Special Meeting", date: "2026-12-11" },
      ] } } }));
    const extract = createExtractor({ apiKey: "k", fetch: fetch as typeof globalThis.fetch });
    const out = await extract({ name: "Bucks County Board of Elections", url: "https://example.gov", kind: "election" }, new Date("2026-12-01T00:00:00Z"));
    expect(out.map((o) => [o.title, o.entryType])).toEqual([["Regular Meeting", "meeting"], ["Special Meeting", undefined]]);
  });
});

describe("dateShownOnPage", () => {
  it("finds dates in the usual forms", async () => {
    const { dateShownOnPage } = await import("@/lib/meetings/firecrawl");
    expect(dateShownOnPage("2026-12-10", "Board meeting Thursday, December 10, 2026 at 10am")).toBe(true);
    expect(dateShownOnPage("2026-12-10", "Dec. 10 — Special meeting")).toBe(true);
    expect(dateShownOnPage("2026-12-08", "12/08/2026 Regular Meeting")).toBe(true);
    expect(dateShownOnPage("2026-09-03", "Sept. 3rd meeting")).toBe(true);
    expect(dateShownOnPage("2026-12-01", "December 18, 2026")).toBe(false);
    expect(dateShownOnPage("2026-12-10", "For upcoming Board of Elections meetings, see our website calendar.")).toBe(false);
  });

  it("drops entries whose date isn't on the page", async () => {
    const { createExtractor } = await import("@/lib/meetings/firecrawl");
    const fetch = async () =>
      new Response(JSON.stringify({ success: true, data: {
        markdown: "Regular Meeting - December 8, 2026",
        json: { meetings: [{ title: "Regular Meeting", date: "2026-12-08" }, { title: "Board of Elections Meeting", date: "2026-12-15" }] },
      } }));
    const out = await createExtractor({ apiKey: "k", fetch: fetch as typeof globalThis.fetch })(
      { name: "Montgomery County Election Board", url: "https://example.gov", kind: "election" }, new Date("2026-12-01T00:00:00Z"));
    expect(out.map((o) => o.title)).toEqual(["Regular Meeting"]);
  });
});

describe("county board prompt", () => {
  it("sends the election-administration instructions for county boards", async () => {
    const { createExtractor } = await import("@/lib/meetings/firecrawl");
    let sent = "";
    const fetch = (async (_u: string, init?: RequestInit) => {
      sent = String(init?.body ?? "");
      return Response.json({ data: { json: { meetings: [] }, markdown: "" } });
    }) as unknown as typeof globalThis.fetch;
    await createExtractor({ apiKey: "k", fetch })({ name: "Maricopa County Board of Supervisors", url: "https://x.gov", kind: "general" }, new Date("2026-12-14T00:00:00Z"));
    expect(sent).toMatch(/voting equipment \(tabulators/);
    expect(sent).toMatch(/contracts with election vendors/);
    expect(sent).not.toMatch(/budget-only/);
  });
});
