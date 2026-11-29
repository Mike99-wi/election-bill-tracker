import type { SendMail } from "@/lib/mail/send";
import { describe, it, expect, vi } from "vitest";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { runDigest } from "@/lib/digest/run";
import { bills, digestRuns, users, ingestRuns } from "@/db/schema";

describe("runDigest", () => {
  it("excludes backfilled and already-digested bills, skips opted-out users, records digestRuns", async () => {
    const db = await createTestDb();
    await db.insert(users).values([
      { email: "a@co.com", role: "admin" },
      { email: "b@co.com", role: "member", digestOptIn: false },
      { email: "c@co.com", role: "member" },
    ]);
    await db.insert(digestRuns).values({ sentAt: new Date("2027-01-04T13:00:00Z"), billCount: 0 });
    await db.insert(bills).values([
      sampleBill({ id: "old", identifier: "HB 1", firstSeenAt: new Date("2027-01-03T12:00:00Z") }),
      sampleBill({ id: "back", identifier: "HB 2", firstSeenAt: new Date("2027-01-06T12:00:00Z"), backfilled: true }),
      sampleBill({ id: "new", identifier: "HB 3", firstSeenAt: new Date("2027-01-06T12:00:00Z") }),
    ]);
    await db.insert(ingestRuns).values({ startedAt: new Date("2027-01-11T12:00:00Z"), finishedAt: new Date("2027-01-11T12:05:00Z") });
    const sendMail = vi.fn<SendMail>(async () => {});
    const now = new Date("2027-01-11T13:00:00Z");
    const r = await runDigest({ db, sendMail, now: () => now, appUrl: "https://x" });
    expect(r).toEqual({ sent: true, billCount: 1 });
    const msg = sendMail.mock.calls[0][0];
    expect(msg.to.sort()).toEqual(["a@co.com", "c@co.com"]);
    expect(msg.text).toContain("HB 3");
    expect(msg.text).not.toContain("HB 1");
    expect(msg.text).not.toContain("HB 2");
    expect(msg.text).toContain("Jan 11, 2027, 6:05 AM CST");
    const runs = await db.select().from(digestRuns).orderBy(digestRuns.id);
    expect(runs).toHaveLength(2);
    expect(runs[1]).toMatchObject({ billCount: 1 });
    expect(runs[1].sentAt.toISOString()).toBe(now.toISOString());
  });

  it("first digest includes all non-backfilled bills", async () => {
    const db = await createTestDb();
    await db.insert(users).values({ email: "a@co.com", role: "admin" });
    await db.insert(bills).values([sampleBill({ id: "n1" }), sampleBill({ id: "b1", backfilled: true })]);
    const sendMail = vi.fn<SendMail>(async () => {});
    const r = await runDigest({ db, sendMail, appUrl: "https://x" });
    expect(r.billCount).toBe(1);
  });
});
