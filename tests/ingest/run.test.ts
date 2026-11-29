import type { SendMail } from "@/lib/mail/send";
import { describe, it, expect, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/testDb";
import { osBill, seedTerms, fakeClient } from "../helpers/factories";
import { runIngest } from "@/lib/ingest/run";
import { bills, triage, ingestCursors, ingestRuns, users } from "@/db/schema";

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
    const [t] = await db.select().from(triage);
    expect(t.status).toBe("New");
    const [run] = await db.select().from(ingestRuns);
    expect(run.finishedAt).not.toBeNull();
    expect(run.succeeded).toEqual(["Ohio"]);
  });

  it("marks first run as backfill", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b1", "Election code")] }), now: () => T0, jurisdictions: ["Ohio"] });
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b2", "Voter rolls")] }), now: () => T1, jurisdictions: ["Ohio"] });
    const rows = await db.select().from(bills).orderBy(bills.id);
    expect(rows.map((r) => [r.id, r.backfilled])).toEqual([["b1", true], ["b2", false]]);
  });

  it("uses backfillSince when there is no cursor", async () => {
    const db = await createTestDb();
    const client = fakeClient({});
    await runIngest({ db, client, now: () => T0, jurisdictions: ["Ohio"], backfillSince: new Date("2026-11-01") });
    expect(client.calls[0].since.toISOString()).toBe("2026-11-01T00:00:00.000Z");
  });

  it("preserves triage on re-ingest", async () => {
    const db = await createTestDb();
    await seedTerms(db);
    await runIngest({ db, client: fakeClient({ Ohio: [osBill("b1", "Election code")] }), now: () => T0, jurisdictions: ["Ohio"] });
    const [before] = await db.select().from(bills);
    await db.update(triage).set({ status: "Watching", notes: "call clerk" }).where(eq(triage.billId, "b1"));
    const updated = osBill("b1", "Election code", "Ohio", { latest_action_description: "Referred to Elections Committee" });
    const s = await runIngest({ db, client: fakeClient({ Ohio: [updated] }), now: () => T1, jurisdictions: ["Ohio"] });
    expect(s.newBills).toBe(0);
    const rows = await db.select().from(bills);
    expect(rows).toHaveLength(1);
    expect(rows[0].latestAction).toBe("Referred to Elections Committee");
    expect(rows[0].firstSeenAt.toISOString()).toBe(before.firstSeenAt.toISOString());
    const [t] = await db.select().from(triage);
    expect(t.status).toBe("Watching");
    expect(t.notes).toBe("call clerk");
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
    const cursors = Object.fromEntries((await db.select().from(ingestCursors)).map((c) => [c.jurisdiction, c.lastSuccessAt.toISOString()]));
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

  it("alerts admins when 5 fail", async () => {
    const db = await createTestDb();
    await db.insert(users).values([
      { email: "admin@co.com", role: "admin" },
      { email: "member@co.com", role: "member" },
    ]);
    const js = ["A", "B", "C", "D", "E"];
    const client = fakeClient(Object.fromEntries(js.map((j) => [j, new Error("boom")])));
    const sendMail = vi.fn<SendMail>(async () => {});
    await runIngest({ db, client, now: () => T0, jurisdictions: js, sendMail });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: ["admin@co.com"], subject: "Bill tracker: ingest problem" });
  });

  it("does not alert when fewer than 5 fail", async () => {
    const db = await createTestDb();
    await db.insert(users).values({ email: "admin@co.com", role: "admin" });
    const sendMail = vi.fn<SendMail>(async () => {});
    await runIngest({ db, client: fakeClient({ A: new Error("x") }), now: () => T0, jurisdictions: ["A", "B"], sendMail });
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
