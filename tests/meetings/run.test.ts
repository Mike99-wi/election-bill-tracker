import { describe, it, expect } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { meetingSources, meetings, filterTerms } from "@/db/schema";
import { runMeetingsCheck } from "@/lib/meetings/run";
import type { MeetingExtractor, ExtractedMeeting } from "@/lib/meetings/firecrawl";
import type { DB } from "@/db/types";

const NOW = new Date("2026-11-29T19:00:00Z");
const DAY = 86_400_000;
const m = (title: string, date: string, extra: Partial<ExtractedMeeting> = {}): ExtractedMeeting => ({
  title, date, time: null, location: null, agendaUrl: null, detailUrl: null, electionItems: null, ...extra,
});

async function addSources(db: DB, n: number, lastCheckedAt: (i: number) => Date | null = () => null) {
  const rows = Array.from({ length: n }, (_, i) => ({
    state: "Ohio", name: `Board ${i}`, url: `https://example.gov/${i}`, kind: "election" as const, lastCheckedAt: lastCheckedAt(i),
  }));
  return db.insert(meetingSources).values(rows).returning();
}

describe("runMeetingsCheck", () => {
  it("checks only sources not checked in the last ~week, oldest first", async () => {
    const db = await createTestDb();
    await addSources(db, 3, (i) => [new Date(NOW.getTime() - 2 * DAY), null, new Date(NOW.getTime() - 8 * DAY)][i]);
    const seen: string[] = [];
    const extract: MeetingExtractor = async (s) => (seen.push(s.name), []);
    const r = await runMeetingsCheck({ db, extract, now: () => NOW });
    expect(seen).toEqual(["Board 1", "Board 2"]);
    expect(r.checked).toBe(2);
  });

  it("skips inactive sources", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await db.update(meetingSources).set({ active: false }).where(eq(meetingSources.id, s.id));
    const r = await runMeetingsCheck({ db, extract: async () => [], now: () => NOW });
    expect(r.checked).toBe(0);
  });

  it("saves meetings, updates existing ones instead of duplicating, and records the check", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await runMeetingsCheck({ db, extract: async () => [m("Regular Meeting", "2026-12-08", { time: "9:30 AM" })], now: () => NOW });
    const later = new Date(NOW.getTime() + 8 * DAY);
    await runMeetingsCheck({
      db,
      extract: async () => [m("Regular Meeting", "2026-12-08", { time: "10:00 AM" }), m("Canvass", "2026-12-15")],
      now: () => later,
    });
    const rows = await db.select().from(meetings).orderBy(meetings.date);
    expect(rows.map((r) => [r.title, r.time])).toEqual([["Regular Meeting", "10:00 AM"], ["Canvass", null]]);
    expect(rows[0].firstSeenAt.toISOString()).toBe(NOW.toISOString());
    const [src] = await db.select().from(meetingSources).where(eq(meetingSources.id, s.id));
    expect(src.lastCheckedAt?.toISOString()).toBe(later.toISOString());
    expect(src.lastFound).toBe(2);
    expect(src.lastError).toBeNull();
  });

  it("ignores meetings more than 30 days old", async () => {
    const db = await createTestDb();
    await addSources(db, 1);
    await runMeetingsCheck({ db, extract: async () => [m("Old", "2026-09-01"), m("Recent", "2026-11-10")], now: () => NOW });
    expect((await db.select().from(meetings)).map((r) => r.title)).toEqual(["Recent"]);
  });

  it("records an error without marking the source checked, and carries on with the rest", async () => {
    const db = await createTestDb();
    await addSources(db, 2);
    const extract: MeetingExtractor = async (s) => {
      if (s.name === "Board 0") throw new Error("Firecrawl 429: slow down");
      return [m("Meeting", "2026-12-01")];
    };
    const r = await runMeetingsCheck({ db, extract, now: () => NOW });
    expect(r.failed).toEqual([{ name: "Board 0", error: "Firecrawl 429: slow down" }]);
    const rows = await db.select().from(meetingSources).orderBy(meetingSources.id);
    expect(rows[0].lastCheckedAt).toBeNull();
    expect(rows[0].lastError).toBe("Firecrawl 429: slow down");
    expect(rows[1].lastCheckedAt?.toISOString()).toBe(NOW.toISOString());
  });

  it("stops starting new sources when the time budget is spent", async () => {
    const db = await createTestDb();
    await addSources(db, 4);
    let t = NOW.getTime();
    const extract: MeetingExtractor = async () => ((t += 60_000), []);
    const r = await runMeetingsCheck({ db, extract, now: () => new Date(t), budgetMs: 150_000 });
    expect(r.checked).toBe(3);
    expect(r.remaining).toBe(1);
  });

  it("checks every active source when force is set", async () => {
    const db = await createTestDb();
    await addSources(db, 2, () => new Date(NOW.getTime() - DAY));
    const r = await runMeetingsCheck({ db, extract: async () => [], now: () => NOW, force: true });
    expect(r.checked).toBe(2);
  });

  it("keeps county board meetings only when the title or agenda items are about elections, and clears old ones that aren't", async () => {
    const db = await createTestDb();
    await db.insert(filterTerms).values({ term: "ballot", type: "include" });
    const [clark, boe] = await db.insert(meetingSources).values([
      { state: "Nevada", name: "Clark County Commission", url: "https://clark.gov", kind: "general" },
      { state: "Ohio", name: "Franklin BOE", url: "https://f.gov", kind: "election" },
    ]).returning();
    await db.insert(meetings).values([
      { sourceId: clark.id, title: "Zoning Commission Meeting", date: "2026-12-02", electionItems: "Agenda not shown; check for election items" },
      { sourceId: boe.id, title: "Regular Board Meeting", date: "2026-12-03" },
    ]);
    await runMeetingsCheck({
      db, now: () => NOW, sourceIds: [clark.id],
      extract: async () => [
        m("Board of County Commissioners Zoning Meeting", "2026-12-16"),
        m("Board of County Commissioners Meeting", "2026-12-08", { electionItems: "Canvass of the vote for the special election" }),
        m("Special Meeting", "2026-12-09", { electionItems: "Approve ballot printing contract" }),
        m("Board of County Commissioners Meeting", "2026-12-15"),
      ],
    });
    const rows = await db.select().from(meetings).orderBy(meetings.date);
    expect(rows.map((r) => [r.title, r.date])).toEqual([
      ["Regular Board Meeting", "2026-12-03"],
      ["Board of County Commissioners Meeting", "2026-12-08"],
      ["Special Meeting", "2026-12-09"],
    ]);
  });
});


describe("calendar entry types", () => {
  it("keeps only public meetings: drops trainings, deadlines, notes, closures and election days", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    const extract: MeetingExtractor = async () => [
      m("Board of Elections Meeting", "2026-12-10"),
      m("Pre-canvass of mail-in ballots", "2026-12-11"),
      m("Last Day to Register to Vote", "2026-12-12"),
      m("Mail-in Ballot Application Deadline", "2026-12-13"),
      m("Note: Voter Services Office Closed", "2026-12-14"),
      m("Municipal Election", "2026-12-15"),
      m("Poll Worker Training", "2026-12-16"),
      m("Holiday", "2026-12-17", { entryType: undefined }),
      m("Logic and accuracy demonstration", "2026-12-18", { entryType: "meeting" }),
      m("Board Meeting", "2026-12-19", { entryType: "deadline" }),
    ];
    await runMeetingsCheck({ db, extract, now: () => NOW });
    const rows = await db.select().from(meetings).where(eq(meetings.sourceId, s.id)).orderBy(meetings.date);
    expect(rows.map((r) => [r.title, r.entryType])).toEqual([
      ["Board of Elections Meeting", "meeting"],
      ["Pre-canvass of mail-in ballots", "meeting"],
      ["Logic and accuracy demonstration", "meeting"],
    ]);
  });

  it("clears trainings, deadlines and notes saved earlier", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1, () => NOW);
    await db.insert(meetings).values([
      { sourceId: s.id, title: "Reminder: office closed", date: "2026-12-10" },
      { sourceId: s.id, title: "Voter Registration Deadline", date: "2026-12-11" },
      { sourceId: s.id, title: "Special Meeting", date: "2026-12-12" },
    ]);
    await runMeetingsCheck({ db, extract: async () => [], now: () => NOW });
    expect((await db.select().from(meetings).orderBy(meetings.date)).map((r) => r.title)).toEqual(["Special Meeting"]);
  });
});

describe("entries a page stops showing", () => {
  it("removes upcoming entries no longer on the page, keeps past ones", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await db.insert(meetings).values([
      { sourceId: s.id, title: "Board of Elections Meeting", date: "2026-12-15" },
      { sourceId: s.id, title: "Regular Meeting", date: "2026-11-20" },
      { sourceId: s.id, title: "Special Meeting", date: "2026-12-20" },
    ]);
    await runMeetingsCheck({ db, extract: async () => [m("Special Meeting", "2026-12-20")], now: () => NOW });
    expect((await db.select().from(meetings).orderBy(meetings.date)).map((r) => r.title)).toEqual(["Regular Meeting", "Special Meeting"]);
  });
});

describe("backup sources", () => {
  const MAIN = "https://example.gov/0";
  const BACKUP = "https://backup.example.gov/feed/";

  it("doesn't read the backup on a first failure; tries the main source again next time", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await db.update(meetingSources).set({ backupUrl: BACKUP }).where(eq(meetingSources.id, s.id));
    const read: string[] = [];
    const r = await runMeetingsCheck({ db, now: () => NOW, extract: async (src) => { read.push(src.url); throw new Error("Legistar 500"); } });
    expect(read).toEqual([MAIN]);
    expect(r.failed[0].error).toBe("Legistar 500");
    const [src] = await db.select().from(meetingSources);
    expect(src).toMatchObject({ lastCheckedAt: null, lastError: "Legistar 500" });
  });

  it("uses the backup when the main source fails twice in a row, adds only days with nothing listed, and removes nothing", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await db.update(meetingSources).set({ backupUrl: BACKUP, lastError: "Legistar 500" }).where(eq(meetingSources.id, s.id));
    await db.insert(meetings).values({ sourceId: s.id, title: "Regular Meeting", date: "2026-12-10", time: "9:00 AM" });
    const read: string[] = [];
    const r = await runMeetingsCheck({
      db, now: () => NOW,
      extract: async (src) => {
        read.push(src.url);
        if (src.url === MAIN) throw new Error("Legistar 500");
        return [m("UPCOMING BOARD MEETING", "2026-12-10", { time: "10:00 AM" }), m("Special Meeting - canvass", "2026-12-12")];
      },
    });
    expect(read).toEqual([MAIN, BACKUP]);
    expect(r.usedBackup).toEqual(["Board 0"]);
    const rows = await db.select().from(meetings).orderBy(meetings.date);
    expect(rows.map((x) => [x.date, x.title, x.time, x.via])).toEqual([
      ["2026-12-10", "Regular Meeting", "9:00 AM", "main"],
      ["2026-12-12", "Special Meeting - canvass", null, "backup"],
    ]);
    const [src] = await db.select().from(meetingSources);
    expect(src.lastVia).toBe("backup");
    expect(src.lastCheckedAt?.toISOString()).toBe(NOW.toISOString()); // back on the weekly schedule
    expect(src.lastError).toMatch(/failed twice in a row, so the backup was used: Legistar 500/);
  });

  it("lets the main source take over again, replacing backup entries", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await db.update(meetingSources).set({ backupUrl: BACKUP }).where(eq(meetingSources.id, s.id));
    await db.insert(meetings).values({ sourceId: s.id, title: "UPCOMING BOARD MEETING", date: "2026-12-12", via: "backup" });
    await runMeetingsCheck({ db, now: () => NOW, extract: async () => [m("Board Meeting", "2026-12-12")] });
    const rows = await db.select().from(meetings);
    expect(rows.map((x) => [x.title, x.via])).toEqual([["Board Meeting", "main"]]);
    const [src] = await db.select().from(meetingSources);
    expect(src).toMatchObject({ lastVia: "main", lastError: null });
  });

  it("reports both failures when the backup fails too", async () => {
    const db = await createTestDb();
    const [s] = await addSources(db, 1);
    await db.update(meetingSources).set({ backupUrl: BACKUP, lastError: "main down" }).where(eq(meetingSources.id, s.id));
    const r = await runMeetingsCheck({ db, now: () => NOW, extract: async (src) => { throw new Error(src.url === MAIN ? "main down" : "backup down"); } });
    expect(r.failed[0].error).toBe("Main source failed: main down Backup also failed: backup down");
  });
});
