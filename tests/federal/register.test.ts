import { describe, it, expect } from "vitest";
import { isRegisterUrl, readRegisterMeetings, readRegisterNotices, registerUrl, FEDERAL_MEETING_SOURCES } from "@/lib/federal/register";
import { createTestDb } from "../helpers/testDb";
import { noticeSources, notices, filterTerms, meetingSources } from "@/db/schema";
import { runNoticesCheck } from "@/lib/notices/run";
import { createNoticeReader } from "@/lib/notices/reader";
import { listMeetings } from "@/lib/meetings/query";
import { listNotices } from "@/lib/notices/query";

const TODAY = new Date("2026-12-07T17:00:00Z");
const eac = { name: "Election Assistance Commission" };
const doc = (over: Record<string, unknown>) => ({
  title: "Sunshine Act Meetings", type: "Notice", agencies: [eac], publication_date: "2026-11-23", comments_close_on: null,
  html_url: "https://www.federalregister.gov/d/x", dates: null, abstract: null, comment_url: null, document_number: "x", action: null, ...over,
});
const api = (results: unknown[]) => (async () => Response.json({ results })) as unknown as typeof fetch;

describe("Federal Register addresses", () => {
  it("builds searches the reader recognizes", () => {
    const url = registerUrl({ agencies: ["election-assistance-commission"], types: ["NOTICE"], term: "Sunshine Act" });
    expect(isRegisterUrl(url)).toBe(true);
    expect(decodeURIComponent(url)).toContain("conditions[agencies][]=election-assistance-commission");
    expect(isRegisterUrl(FEDERAL_MEETING_SOURCES[0].url)).toBe(true);
    expect(isRegisterUrl("https://www.eac.gov/events")).toBe(false);
  });
});

describe("readRegisterMeetings", () => {
  it("takes the meeting day from DATES, ignores registration deadlines, and lets the newest (correction) win", async () => {
    const out = await readRegisterMeetings("https://www.federalregister.gov/api/v1/documents.json?x", {
      fetch: api([
        doc({ title: "Sunshine Act Meetings; Correction", html_url: "https://fr/correction",
          dates: "Tuesday, December 15, 2026, 8:30 a.m. to 4:30 p.m. ET. The public registration deadline for the event is on or before December 8, 2026.",
          abstract: "The EAC published a document ... incorrect start time." }),
        doc({ dates: "Tuesday, December 15, 2026, 9:00 a.m. to 4:30 p.m. ET. The public registration deadline for the event is on or before December 8, 2026.",
          abstract: "Public Meeting: U.S. Election Assistance Commission Technical Guidelines Development Committee (TGDC) 2026 Annual Meeting." }),
        doc({ title: "Agency Information Collection Activities", dates: "Comments must be received by December 9, 2026." }),
      ]),
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ date: "2026-12-15", time: "8:30 a.m. to 4:30 p.m. ET", detailUrl: "https://fr/correction" });
  });
});

describe("readRegisterNotices and the notices check", () => {
  it("keeps every federal document (no keyword filter), with deadline and comment link, and doesn't open it for details", async () => {
    const db = await createTestDb();
    await db.insert(filterTerms).values([{ term: "ballot", type: "include" }]);
    await db.insert(noticeSources).values({ state: "Federal", name: "EAC rules", url: registerUrl({ agencies: ["election-assistance-commission"] }) });
    const fetch = api([
      doc({ title: "Agency Information Collection Activities", publication_date: "2026-11-06", comments_close_on: "2026-12-09",
        dates: "Comments must be received by 5 p.m. Eastern on Wednesday, December 9, 2026.", comment_url: "http://www.regulations.gov/commenton/EAC-1",
        abstract: "EAC Progress Report extension." }),
      doc({ title: "Sunshine Act Meetings", dates: "Tuesday, December 15, 2026" }),
      doc({ title: "Old notice", publication_date: "2026-01-01" }),
    ]);
    const opened: string[] = [];
    await runNoticesCheck({ db, now: () => TODAY, extract: createNoticeReader({ firecrawlKey: null, fetch }), readDetails: async (u) => (opened.push(u), {
      commentDeadline: null, commentTime: null, commentHow: null, commentEmail: null, commentUrl: null, hearingDate: null, hearingDetails: null }) });
    const rows = await db.select().from(notices);
    expect(rows.map((r) => r.title)).toEqual(["Agency Information Collection Activities"]);
    expect(rows[0]).toMatchObject({ commentDeadline: "2026-12-09", commentTime: "5 p.m. Eastern", commentUrl: "https://www.regulations.gov/commenton/EAC-1", noticeType: "Notice" });
    expect(opened).toEqual([]);
  });

  it("reads directly from the API with no Firecrawl key", async () => {
    const out = await readRegisterNotices("https://www.federalregister.gov/api/v1/documents.json?x", TODAY, {
      fetch: api([doc({ title: "Proposed rule on X", type: "Proposed Rule", publication_date: "2026-12-01", comments_close_on: "2027-01-30" })]),
    });
    expect(out[0]).toMatchObject({ noticeType: "Proposed rule", commentDeadline: "2027-01-30", fromRegister: true });
  });
});

describe("federal items stay off the state pages", () => {
  it("are left out when excluded and listed when asked for", async () => {
    const db = await createTestDb();
    const [fed, oh] = await db.insert(meetingSources).values([
      { state: "Federal", name: "EAC", url: "https://fr/1", kind: "election" },
      { state: "Ohio", name: "Franklin", url: "https://oh/1", kind: "election" },
    ]).returning();
    const { meetings } = await import("@/db/schema");
    await db.insert(meetings).values([{ sourceId: fed.id, title: "TGDC", date: "2026-12-15" }, { sourceId: oh.id, title: "Board", date: "2026-12-16" }]);
    expect((await listMeetings(db, { today: "2026-12-07", excludeState: "Federal" })).map((m) => m.title)).toEqual(["Board"]);
    expect((await listMeetings(db, { today: "2026-12-07", state: "Federal" })).map((m) => m.title)).toEqual(["TGDC"]);
    expect(await listNotices(db, { today: "2026-12-07", excludeState: "Federal" })).toEqual([]);
  });
});

describe("migration 0014", () => {
  it("adds the federal sources once", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const path = await import("node:path");
    const schema = await import("@/db/schema");
    const db = drizzle(new PGlite(), { schema });
    await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
    const ms = (await db.select().from(schema.meetingSources)).filter((m) => m.state === "Federal");
    const ns = await db.select().from(schema.noticeSources);
    expect(ms).toHaveLength(4);
    expect(ms[0].backupUrl).toBe("https://www.eac.gov/events");
    expect(ns).toHaveLength(3);
  });
});

describe("migrations 0016 and 0017", () => {
  it("end with Dallas and Clark on the list once, with their old meetings gone", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const path = await import("node:path");
    const schema = await import("@/db/schema");
    const db = drizzle(new PGlite(), { schema });
    await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../drizzle") });
    const names = (await db.select().from(schema.meetingSources)).map((s) => s.name);
    expect(names.filter((n) => n === "Dallas County Elections Commission")).toHaveLength(1);
    expect(names.filter((n) => n === "Clark County Commission")).toHaveLength(1);
    const clark = (await db.select().from(schema.meetingSources)).find((s) => s.name === "Clark County Commission")!;
    expect(clark).toMatchObject({ kind: "general", lastCheckedAt: null });
    expect(clark.backupUrl).toContain("clarkcountynv.gov");
  });
});
