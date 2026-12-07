import { describe, it, expect } from "vitest";
import { createNoticeExtractor, sourceUrl } from "@/lib/notices/firecrawl";

const ok = (json: unknown) => new Response(JSON.stringify({ success: true, data: { json } }), { status: 200 });

function harness(responses: (() => Response)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return responses.shift()!();
  }) as typeof globalThis.fetch;
  return { calls, extract: createNoticeExtractor({ apiKey: "FC", fetch }) };
}

const source = { state: "Arizona", name: "Arizona Administrative Register", url: "https://example.gov/register/{year}/log.html" };

describe("notice extraction", () => {
  it("fills {year} in the page address", () => {
    expect(sourceUrl("https://x.gov/{year}/a", new Date("2027-01-03T12:00:00Z"))).toBe("https://x.gov/2027/a");
    expect(sourceUrl("https://x.gov/a", new Date("2027-01-03T12:00:00Z"))).toBe("https://x.gov/a");
  });

  it("asks for election notices only and returns cleaned notices", async () => {
    const h = harness([
      () =>
        ok({
          notices: [
            {
              title: "Proposed rules on electronic pollbooks", agency: "Secretary of State", noticeType: "Proposed rule",
              summary: "Sets pollbook standards", publishedDate: "2026-11-20", commentDeadline: "2026-12-21",
              hearingDate: "not listed", url: "/notices/R26-101.pdf",
            },
            { title: "  " },
          ],
        }),
    ]);
    const out = await h.extract(source, new Date("2026-12-01T12:00:00Z"));
    const body = JSON.parse(String(h.calls[0].init.body));
    expect(body.url).toBe("https://example.gov/register/2026/log.html");
    expect(body.formats[0].schema.properties.notices.type).toBe("array");
    expect(body.formats[0].prompt).toContain("Arizona");
    expect(body.formats[0].prompt).toContain("2026-12-01");
    expect(body.formats[0].prompt).toMatch(/campaign finance/i);
    expect(out).toEqual([
      {
        title: "Proposed rules on electronic pollbooks", agency: "Secretary of State", noticeType: "Proposed rule",
        summary: "Sets pollbook standards", publishedDate: "2026-11-20", commentDeadline: "2026-12-21",
        hearingDate: null, url: "https://example.gov/notices/R26-101.pdf",
      },
    ]);
  });

  it("drops dates too far ahead to be a real comment deadline or hearing", async () => {
    const h = harness([
      () => ok({ notices: [{ title: "SS 091-26 scope statement", commentDeadline: "2029-05-01", hearingDate: "2028-01-10", publishedDate: "2026-11-01" }] }),
    ]);
    const [out] = await h.extract(source, new Date("2026-12-01T12:00:00Z"));
    expect([out.commentDeadline, out.hearingDate, out.publishedDate]).toEqual([null, null, "2026-11-01"]);
    const body = JSON.parse(String(h.calls[0].init.body));
    expect(body.formats[0].prompt).toMatch(/expiration/i);
  });

  it("reports Firecrawl errors", async () => {
    const h = harness([() => new Response("Payment required", { status: 402 })]);
    await expect(h.extract(source, new Date())).rejects.toThrow(/Firecrawl 402/);
  });
});

describe("createCommentReader", () => {
  it("cleans up what the notice says about commenting", async () => {
    const { createCommentReader } = await import("@/lib/notices/firecrawl");
    const fetch = async () => new Response(JSON.stringify({ data: { json: {
      commentDeadline: "2026-12-18", commentTime: "5:00 p.m.", commentHow: "Mail to Office of Elections.",
      commentEmail: "mailto:rules@ohiosos.gov", commentUrl: "/comment", hearingDate: "2029-01-01", hearingDetails: "  ",
    } } }));
    const read = createCommentReader({ apiKey: "k", fetch: fetch as typeof globalThis.fetch });
    expect(await read("https://sos.example/notice.pdf", "Rule", new Date("2026-12-01T00:00:00Z"))).toEqual({
      commentDeadline: "2026-12-18", commentTime: "5:00 p.m.", commentHow: "Mail to Office of Elections.",
      commentEmail: "rules@ohiosos.gov", commentUrl: "https://sos.example/comment", hearingDate: null, hearingDetails: null,
    });
  });
});
