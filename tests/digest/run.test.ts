import { describe, it, expect, vi } from "vitest";
import type { SendMail } from "@/lib/mail/send";
import { createTestDb } from "../helpers/testDb";
import { sampleBill } from "../helpers/factories";
import { runDigest, sendTestDigest } from "@/lib/digest/run";
import { bills, digestRuns, digestRecipients, ingestRuns, meetingSources, meetings, noticeSources, notices } from "@/db/schema";

describe("runDigest", () => {
  it("sends new, visible, non-backfilled bills since the last digest to recipients and records the run", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values([{ email: "a@co.com" }, { email: "c@co.com" }]);
    await db.insert(digestRuns).values({ sentAt: new Date("2027-01-04T13:00:00Z"), billCount: 0 });
    await db.insert(bills).values([
      sampleBill({ id: "old", identifier: "HB 1", firstSeenAt: new Date("2027-01-03T12:00:00Z") }),
      sampleBill({ id: "back", identifier: "HB 2", firstSeenAt: new Date("2027-01-06T12:00:00Z"), backfilled: true }),
      sampleBill({ id: "new", identifier: "HB 3", firstSeenAt: new Date("2027-01-06T12:00:00Z") }),
      sampleBill({ id: "hid", identifier: "HB 4", firstSeenAt: new Date("2027-01-06T12:00:00Z"), hidden: true }),
    ]);
    await db.insert(ingestRuns).values({ startedAt: new Date("2027-01-11T12:00:00Z"), finishedAt: new Date("2027-01-11T12:05:00Z") });
    const sendMail = vi.fn<SendMail>(async () => {});
    const now = new Date("2027-01-11T13:00:00Z");
    const r = await runDigest({ db, sendMail, mailConfigured: true, now: () => now, appUrl: "https://x" });
    expect(r).toEqual({ sent: true, billCount: 1 });
    const msg = sendMail.mock.calls[0][0];
    expect(msg.to.sort()).toEqual(["a@co.com", "c@co.com"]);
    expect(msg.text).toContain("HB 3");
    for (const id of ["HB 1", "HB 2", "HB 4"]) expect(msg.text).not.toContain(id);
    expect(msg.text).toContain("Jan 11, 2027, 6:05 AM CST");
    const runs = await db.select().from(digestRuns).orderBy(digestRuns.id);
    expect(runs).toHaveLength(2);
    expect(runs[1].sentAt.toISOString()).toBe(now.toISOString());
  });

  it("without Resend configured, sends nothing but still moves the window", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "a@co.com" });
    await db.insert(bills).values(sampleBill({ id: "n1" }));
    const sendMail = vi.fn<SendMail>(async () => {});
    const r = await runDigest({ db, sendMail, mailConfigured: false, appUrl: "https://x" });
    expect(r).toEqual({ sent: false, billCount: 1, reason: "Email isn't set up yet (no Resend key)." });
    expect(sendMail).not.toHaveBeenCalled();
    expect(await db.select().from(digestRuns)).toHaveLength(1);
  });

  it("with no recipients, sends nothing", async () => {
    const db = await createTestDb();
    const sendMail = vi.fn<SendMail>(async () => {});
    const r = await runDigest({ db, sendMail, mailConfigured: true, appUrl: "https://x" });
    expect(r.sent).toBe(false);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("includes meetings in the next 14 days", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "a@co.com" });
    const [src] = await db.insert(meetingSources).values({ state: "Ohio", name: "Franklin BOE", url: "https://f.gov", kind: "election" }).returning();
    await db.insert(meetings).values([
      { sourceId: src.id, title: "Soon", date: "2027-01-15" },
      { sourceId: src.id, title: "Later", date: "2027-02-20" },
      { sourceId: src.id, title: "Past", date: "2027-01-01" },
    ]);
    const sendMail = vi.fn<SendMail>(async () => {});
    await runDigest({ db, sendMail, mailConfigured: true, now: () => new Date("2027-01-11T18:30:00Z"), appUrl: "https://x" });
    const text = sendMail.mock.calls[0][0].text;
    expect(text).toContain("Soon");
    expect(text).not.toContain("Later");
    expect(text).not.toContain("Past");
  });

  it("includes notice deadlines and hearings in the next 21 days", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "a@co.com" });
    const [src] = await db.insert(noticeSources).values({ state: "Iowa", name: "Rules", url: "https://i.gov" }).returning();
    await db.insert(notices).values([
      { sourceId: src.id, title: "Due in two weeks", commentDeadline: "2027-01-25", firstSeenAt: new Date("2026-12-01T00:00:00Z") },
      { sourceId: src.id, title: "Due in two months", commentDeadline: "2027-03-15", firstSeenAt: new Date("2026-12-01T00:00:00Z") },
      { sourceId: src.id, title: "Found this week", firstSeenAt: new Date("2027-01-09T00:00:00Z") },
    ]);
    const sendMail = vi.fn<SendMail>(async () => {});
    await runDigest({ db, sendMail, mailConfigured: true, now: () => new Date("2027-01-11T18:30:00Z"), appUrl: "https://x" });
    const text = sendMail.mock.calls[0][0].text;
    expect(text).toContain("Due in two weeks");
    expect(text).toContain("Found this week");
    expect(text).not.toContain("Due in two months");
  });

  it("sends a test email to one address with the last 7 days of bills, without affecting the Monday email", async () => {
    const db = await createTestDb();
    await db.insert(digestRecipients).values({ email: "team@co.com" });
    await db.insert(digestRuns).values({ sentAt: new Date("2027-01-10T00:00:00Z"), billCount: 0 });
    await db.insert(bills).values([
      sampleBill({ id: "b-recent", identifier: "HB 7", firstSeenAt: new Date("2027-01-08T00:00:00Z") }),
      sampleBill({ id: "b-old", identifier: "HB 8", firstSeenAt: new Date("2026-12-20T00:00:00Z") }),
    ]);
    const sendMail = vi.fn<SendMail>(async () => {});
    const r = await sendTestDigest({ db, sendMail, mailConfigured: true, now: () => new Date("2027-01-11T15:00:00Z"), appUrl: "https://x", to: " Mike@Co.com " });
    expect(r.billCount).toBe(1);
    const msg = sendMail.mock.calls[0][0];
    expect(msg.to).toEqual(["mike@co.com"]);
    expect(msg.subject).toMatch(/^\[Test\] /);
    expect(msg.text).toContain("HB 7");
    expect(msg.text).not.toContain("HB 8");
    expect((await db.select().from(digestRuns)).length).toBe(1);
  });

  it("explains why a test email can't be sent", async () => {
    const db = await createTestDb();
    const sendMail = vi.fn<SendMail>(async () => {});
    await expect(sendTestDigest({ db, sendMail, mailConfigured: false, appUrl: "https://x", to: "a@co.com" })).rejects.toThrow(/RESEND_API_KEY/);
    await expect(sendTestDigest({ db, sendMail, mailConfigured: true, appUrl: "https://x", to: "nope" })).rejects.toThrow(/email address/);
  });
});

