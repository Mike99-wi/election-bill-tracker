import type { OSBill } from "@/lib/openstates/types";
import type { SendMail } from "@/lib/mail/send";
import { describe, it, expect, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { osBill, seedTerms, fakeClient } from "../helpers/factories";
import { runIngest } from "@/lib/ingest/run";
import { bills, ingestCursors, ingestRuns, digestRecipients } from "@/db/schema";

const T0 = new Date("2027-01-10T12:00:00Z");
const T1 = new Date("2027-01-11T12:00:00Z");

describe("runIngest", () => {
  it("stores only matching bills", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    const client = fakeClient({
      Ohio: [osBill("b1", "Absentee ballot deadlines"), osBill("b2", "Highway funding"), osBill("b3", "Dairy rules")],
    });
    const s = await runIngest({ db, client, now: () => T0, jurisdictions: ["Ohio"] });
    expect(s.billsFound).toBe(1);
    expect(s.newBills).toBe(1);
    const rows = await db.select().from(bills);
    expect(rows.map((r) => r.id)).toEqual(["b1"]);
    expect(rows[0].matchedTerms).toEqual(["ballot", "absentee"]);
    expect(rows[0].hidden).toBe(false);
    const [run] = await db.select().from(ingestRuns);
    expect(run.finishedAt).not.toBeNull();
    expect(run.succeeded).toEqual(["Ohio"]);
  });

  it("marks first run as backfill", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b1", "Election code")] }), now: () => T0, jurisdictions: ["Ohio"] });
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b2", "Voter rolls", "Ohio", { created_at: "2027-01-11T09:00:00Z" })] }), now: () => T1, jurisdictions: ["Ohio"] });
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((r) => [r.id, r.backfilled])).toEqual([["b1", true], ["b2", false]]);
  });

  it("uses backfillSince when there is no cursor", async () => {
    const db = await createTestDb();
    const client = fakeClient({});
    await runIngest({ db, client, now: () => T0, jurisdictions: ["Ohio"], backfillSince: new Date("2026-11-01") });
    expect(client.calls[0].since.toISOString()).toBe("2026-11-01T00:00:00.000Z");
  });

  it("preserves hearing date and hidden flag on re-ingest", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b1", "Election code")] }), now: () => T0, jurisdictions: ["Ohio"] });
    const [before] = await db.select().from(bills);
    await db.update(bills).set({ hearingDate: "2027-02-01", hidden: true }).where(eq(bills.id, "b1"));
    const updated = osBill("b1", "Election code", "Ohio", { latest_action_description: "Referred to Elections Committee" });
    const s = await runIngest({ db, client: fakeClient({ Ohio: [updated] }), now: () => T1, jurisdictions: ["Ohio"] });
    expect(s.newBills).toBe(0);
    const rows = await db.select().from(bills);
    expect(rows).toHaveLength(1);
    expect(rows[0].latestAction).toBe("Referred to Elections Committee");
    expect(rows[0].firstSeenAt.toISOString()).toBe(before.firstSeenAt.toISOString());
    expect(rows[0].hearingDate).toBe("2027-02-01");
    expect(rows[0].hidden).toBe(true);
  });

  it("failed jurisdiction keeps old cursor", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await db.insert(ingestCursors).values([
      { jurisdiction: "Texas", lastSuccessAt: T0 },
      { jurisdiction: "Ohio", lastSuccessAt: T0 },
    ]);
    const client = fakeClient({ Texas: new Error("timeout"), Ohio: [osBill("b1", "Election code")] });
    const s = await runIngest({ db, client, now: () => T1, jurisdictions: ["Texas", "Ohio"] });
    expect(s.failed).toEqual([{ jurisdiction: "Texas", error: "timeout" }]);
    expect(s.succeeded).toEqual(["Ohio"]);
    const cursors = Object.fromEntries((await db.select().from(ingestCursors)).map((c) => [c.jurisdiction, c.lastSuccessAt?.toISOString()]));
    expect(cursors.Texas).toBe(T0.toISOString());
    expect(cursors.Ohio).toBe(T1.toISOString());
  });

  it("uses 2-day overlap", async () => {
    const db = await createTestDb();
    await db.insert(ingestCursors).values({ jurisdiction: "Ohio", lastSuccessAt: T0 });
    const client = fakeClient({});
    await runIngest({ db, client, now: () => T1, jurisdictions: ["Ohio"] });
    expect(client.calls[0].since.toISOString()).toBe("2027-01-08T12:00:00.000Z");
  });

  it("alerts when 5 fail (to ALERT_EMAIL, else digest recipients)", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "team@co.com" });
    const js = ["A", "B", "C", "D", "E"];
    const client = fakeClient(Object.fromEntries(js.map((j) => [j, new Error("boom")])));
    const sendMail = vi.fn<SendMail>(async () => {});
    await runIngest({ db, client, now: () => T0, jurisdictions: js, sendMail, mailConfigured: true });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: ["team@co.com"], subject: "State Election Monitor: problem checking bills" });
    process.env.ALERT_EMAIL = "Ops@Co.com, it@co.com";
    await runIngest({ db, client, now: () => T0, jurisdictions: js, sendMail, mailConfigured: true });
    expect(sendMail.mock.calls[1][0].to).toEqual(["ops@co.com", "it@co.com"]);
    delete process.env.ALERT_EMAIL;
  });

  it("skips alerts quietly when email isn't set up", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "team@co.com" });
    const js = ["A", "B", "C", "D", "E"];
    const sendMail = vi.fn<SendMail>(async () => {});
    const s = await runIngest({ db, client: fakeClient(Object.fromEntries(js.map((j) => [j, new Error("boom")]))), now: () => T0, jurisdictions: js, sendMail, mailConfigured: false });
    expect(sendMail).not.toHaveBeenCalled();
    expect(s.failed).toHaveLength(5);
  });

  it("does not alert when fewer than 5 fail", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "team@co.com" });
    const sendMail = vi.fn<SendMail>(async () => {});
    await runIngest({ db, client: fakeClient({ A: new Error("x") }), now: () => T0, jurisdictions: ["A", "B"], sendMail, mailConfigured: true });
    expect(sendMail).not.toHaveBeenCalled();
  });
});

describe("runIngest time budget", () => {
  it("stops starting new jurisdictions once the budget is spent and reports them as skipped", async () => {
    const db = await createTestDb();
    let t = T0.getTime();
    const client = {
      async *billsSince() {
        t += 60_000; // each state takes a minute
      },
    };
    const s = await runIngest({ db, client, now: () => new Date(t), jurisdictions: ["A", "B", "C", "D"], budgetMs: 150_000 });
    expect(s.succeeded).toEqual(["A", "B", "C"]);
    expect(s.skipped).toEqual(["D"]);
    const cursors = (await db.select().from(ingestCursors)).map((c) => c.jurisdiction).sort();
    expect(cursors).toEqual(["A", "B", "C"]);
  });
});

describe("review fixes", () => {
  it("an old bill first seen through an update is stored but marked backfilled (not digest-new)", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await db.insert(ingestCursors).values({ jurisdiction: "Ohio", lastSuccessAt: T0 });
    const old = osBill("old1", "Absentee ballot rules", "Ohio", { created_at: "2026-03-01T12:00:00Z", first_action_date: "2026-03-01" });
    const fresh = osBill("new1", "Voter rolls", "Ohio", { created_at: "2027-01-10T18:00:00Z" });
    await runIngest({ db, client: fakeClient({ Ohio: [old, fresh] }), now: () => T1, jurisdictions: ["Ohio"] });
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((r) => [r.id, r.backfilled])).toEqual([["new1", false], ["old1", true]]);
  });

  it("default backfill date is 2026-11-01", async () => {
    const { defaultBackfillSince } = await import("@/lib/ingest/run");
    delete process.env.BACKFILL_SINCE;
    expect(defaultBackfillSince().toISOString()).toBe("2026-11-01T00:00:00.000Z");
  });

  it("stops mid-state when the budget runs out, keeps that state's cursor, and finishes the run row", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await db.insert(ingestCursors).values({ jurisdiction: "Texas", lastSuccessAt: T0 });
    let t = T1.getTime();
    const client = {
      async *billsSince() {
        for (let i = 0; i < 100; i++) {
          t += 10_000;
          yield osBill(`tx${i}`, "Ballot law", "Texas", { created_at: "2027-01-11T00:00:00Z" });
        }
      },
    };
    const s = await runIngest({ db, client, now: () => new Date(t), jurisdictions: ["Texas"], budgetMs: 100_000 });
    expect(s.succeeded).toEqual([]);
    expect(s.skipped).toEqual(["Texas"]);
    expect(s.billsFound).toBeLessThan(15);
    const [c] = await db.select().from(ingestCursors);
    expect(c.lastSuccessAt?.toISOString()).toBe(T0.toISOString());
    const [run] = await db.select().from(ingestRuns);
    expect(run.finishedAt).not.toBeNull();
    expect(run.skipped).toEqual(["Texas"]);
  });

  it("sets firstSeenAt when each row is inserted, not at run start", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    let t = T0.getTime();
    const client = {
      async *billsSince() {
        t += 120_000;
        yield osBill("late", "Ballot law");
      },
    };
    await runIngest({ db, client, now: () => new Date(t), jurisdictions: ["Ohio"] });
    const [b] = await db.select().from(bills);
    expect(b.firstSeenAt.toISOString()).toBe(new Date(T0.getTime() + 120_000).toISOString());
  });
});

describe("resuming a big state across runs", () => {
  /** Fake client with pages of 2 bills; each page costs 60s of clock. */
  function pagedClient(pages: OSBill[][], clock: { t: number }) {
    const calls: { since: Date; startPage: number }[] = [];
    return {
      calls,
      async *billsSince(_j: string, since: Date, opts?: { startPage?: number; onPageDone?: (p: number) => void }) {
        const start = opts?.startPage ?? 1;
        calls.push({ since, startPage: start });
        for (let p = start; p <= pages.length; p++) {
          clock.t += 60_000;
          for (const b of pages[p - 1]) yield b;
          opts?.onPageDone?.(p);
        }
      },
    };
  }

  it("remembers the next page when time runs out and continues from it next run", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    const pages = [1, 2, 3, 4, 5].map((p) => [osBill(`p${p}a`, "Ballot law"), osBill(`p${p}b`, "Voter law")]);
    const clock = { t: T0.getTime() };
    const client = pagedClient(pages, clock);
    const s1 = await runIngest({ db, client, now: () => new Date(clock.t), jurisdictions: ["Ohio"], budgetMs: 150_000, backfillSince: new Date("2026-11-01") });
    expect(s1.skipped).toEqual(["Ohio"]);
    const [c1] = await db.select().from(ingestCursors);
    expect(c1.lastSuccessAt).toBeNull();
    expect(c1.nextPage).toBe(3); // pages 1-2 finished; page 3 arrived after the budget ran out
    expect(c1.pendingSince?.toISOString()).toBe("2026-11-01T00:00:00.000Z");

    clock.t += 3_600_000;
    const s2 = await runIngest({ db, client, now: () => new Date(clock.t), jurisdictions: ["Ohio"], budgetMs: 400_000 });
    expect(client.calls[1]).toEqual({ since: new Date("2026-11-01"), startPage: 3 });
    expect(s2.succeeded).toEqual(["Ohio"]);
    const [c2] = await db.select().from(ingestCursors);
    expect(c2.nextPage).toBeNull();
    expect(c2.pendingSince).toBeNull();
    expect(c2.lastSuccessAt?.toISOString()).toBe(T0.toISOString()); // when the scan began
    expect((await db.select().from(bills)).length).toBe(10);
    expect((await db.select().from(bills)).every((b) => b.backfilled)).toBe(true);
  });
});

describe("runIngest with backup bills", () => {
  it("takes over a LegiScan copy of the same bill, keeping the team's notes and first-seen time", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    const seen = new Date("2027-01-08T18:00:00Z");
    await db.insert(bills).values({
      id: "legiscan:77", jurisdiction: "Ohio", session: "137th", identifier: "HB 7", title: "Election code", introducedDate: "2027-01-05",
      source: "legiscan", matchedTerms: ["election"], firstSeenAt: seen, backfilled: false, hidden: true, hearingDate: "2027-02-03",
    });
    const s = await runIngest({ db, client: fakeClient({ Ohio: [osBill("b7", "Election code")] }), now: () => T0, jurisdictions: ["Ohio"] });
    expect(s.newBills).toBe(0);
    const rows = await db.select().from(bills);
    expect(rows.map((r) => r.id)).toEqual(["b7"]);
    expect(rows[0]).toMatchObject({ source: "openstates", hidden: true, hearingDate: "2027-02-03", backfilled: false });
    expect(rows[0].firstSeenAt.toISOString()).toBe(seen.toISOString());
  });

  it("leaves a backup bill alone when the number matches a different session", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await db.insert(bills).values({
      id: "web:OH:HB7:2025", jurisdiction: "Ohio", session: "2025", identifier: "HB 7", title: "Election code", introducedDate: "2025-01-05", source: "web",
    });
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b7", "Election code")] }), now: () => T0, jurisdictions: ["Ohio"] });
    expect((await db.select().from(bills)).map((r) => r.id).sort()).toEqual(["b7", "web:OH:HB7:2025"]);
  });
});
