import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { bills, digestRuns, digestRecipients, ingestRuns } from "@/db/schema";
import { listMeetings } from "@/lib/meetings/query";
import { listUpcomingNoticeDates } from "@/lib/notices/query";
import type { DB } from "@/db/types";
import { sendMail as defaultSendMail, isMailConfigured, type SendMail } from "@/lib/mail/send";
import { buildDigest } from "./build";

export type DigestResult = { sent: boolean; billCount: number; reason?: string };

export async function runDigest(deps: {
  db: DB;
  sendMail?: SendMail;
  mailConfigured?: boolean;
  now?: () => Date;
  appUrl: string;
}): Promise<DigestResult> {
  const { db } = deps;
  const sendMail = deps.sendMail ?? defaultSendMail;
  const mailOn = deps.mailConfigured ?? isMailConfigured();
  const now = (deps.now ?? (() => new Date()))();

  const [last] = await db.select().from(digestRuns).orderBy(desc(digestRuns.sentAt)).limit(1);
  const base = and(eq(bills.backfilled, false), eq(bills.hidden, false));
  const rows = await db
    .select({ id: bills.id, jurisdiction: bills.jurisdiction, identifier: bills.identifier, title: bills.title, introducedDate: bills.introducedDate })
    .from(bills)
    .where(last ? and(base, gt(bills.firstSeenAt, last.sentAt)) : base);

  // Record the run even when nothing is sent, so the first real digest (after Resend is added)
  // covers the past week rather than everything since launch.
  await db.insert(digestRuns).values({ sentAt: now, billCount: rows.length });
  if (!mailOn) return { sent: false, billCount: rows.length, reason: "Email isn't set up yet (no Resend key)." };

  const to = (await db.select({ email: digestRecipients.email }).from(digestRecipients)).map((r) => r.email);
  if (to.length === 0) return { sent: false, billCount: rows.length, reason: "No one is on the digest list." };

  const [lastIngest] = await db
    .select({ finishedAt: ingestRuns.finishedAt })
    .from(ingestRuns)
    .where(and(isNotNull(ingestRuns.finishedAt), isNull(ingestRuns.error)))
    .orderBy(desc(ingestRuns.finishedAt))
    .limit(1);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now);
  const until = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(now.getTime() + 14 * 86_400_000));
  const upcoming = (await listMeetings(db, { today, until })).map((m) => ({
    state: m.source.state,
    sourceName: m.source.name,
    title: m.title,
    date: m.date,
    time: m.time,
    link: m.detailUrl ?? m.agendaUrl ?? m.source.url,
  }));
  const noticeUntil = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date(now.getTime() + 21 * 86_400_000));
  const noticeDates = (await listUpcomingNoticeDates(db, { today, until: noticeUntil })).map((n) => ({
    state: n.source.state,
    title: n.title,
    agency: n.agency,
    commentDeadline: n.commentDeadline,
    hearingDate: n.hearingDate,
    link: n.url ?? n.source.url.replaceAll("{year}", today.slice(0, 4)),
  }));
  await sendMail({
    to,
    ...buildDigest({ bills: rows, lastIngestAt: lastIngest?.finishedAt ?? null, appUrl: deps.appUrl, meetings: upcoming, notices: noticeDates }),
  });
  return { sent: true, billCount: rows.length };
}
