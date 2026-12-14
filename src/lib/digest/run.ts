import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { bills, digestRuns, digestRecipients, ingestRuns } from "@/db/schema";
import { listMeetings } from "@/lib/meetings/query";
import { humanPageUrl } from "@/lib/meetings/feeds";
import { listDigestNotices } from "@/lib/notices/query";
import { normalizeEmail } from "@/lib/settings/recipients";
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

  await sendMail({ to, ...(await composeDigest(db, now, deps.appUrl, rows)) });
  return { sent: true, billCount: rows.length };
}

type DigestBillRow = { id: string; jurisdiction: string; identifier: string; title: string; introducedDate: string };

const DAY = 86_400_000;
const central = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(d);

/** Builds the email: the given bills, meetings in the next 14 days, and notices new this week or due in the next 3 weeks. */
async function composeDigest(db: DB, now: Date, appUrl: string, rows: DigestBillRow[]) {
  const [lastIngest] = await db
    .select({ finishedAt: ingestRuns.finishedAt })
    .from(ingestRuns)
    .where(and(isNotNull(ingestRuns.finishedAt), isNull(ingestRuns.error)))
    .orderBy(desc(ingestRuns.finishedAt))
    .limit(1);
  const today = central(now);
  const upcoming = (await listMeetings(db, { today, until: central(new Date(now.getTime() + 14 * DAY)) })).map((m) => ({
    state: m.source.state,
    sourceName: m.source.name,
    title: m.title,
    date: m.date,
    time: m.time,
    link: m.detailUrl ?? m.agendaUrl ?? humanPageUrl(m.source.url),
    entryType: m.entryType,
  }));
  const newSince = new Date(now.getTime() - 7 * DAY);
  const noticeRows = await listDigestNotices(db, { today, until: central(new Date(now.getTime() + 21 * DAY)), newSince });
  const noticeList = noticeRows.map((n) => ({
    state: n.source.state,
    title: n.title,
    agency: n.agency,
    commentDeadline: n.commentDeadline && n.commentDeadline >= today ? n.commentDeadline : null,
    hearingDate: n.hearingDate && n.hearingDate >= today ? n.hearingDate : null,
    link: n.url ?? humanPageUrl(n.source.url.replaceAll("{year}", today.slice(0, 4))),
    isNew: n.firstSeenAt >= newSince,
    commentTime: n.commentTime,
    commentEmail: n.commentEmail,
    commentUrl: n.commentUrl,
  }));
  return buildDigest({ bills: rows, lastIngestAt: lastIngest?.finishedAt ?? null, appUrl, meetings: upcoming, notices: noticeList, now });
}

/**
 * Sends the email as it would look right now, with bills found in the last 7 days, to one address.
 * Doesn't touch the Monday schedule or record a digest run.
 */
export async function sendTestDigest(deps: {
  db: DB;
  sendMail?: SendMail;
  mailConfigured?: boolean;
  now?: () => Date;
  appUrl: string;
  to: string;
}): Promise<{ billCount: number }> {
  const { db } = deps;
  if (!(deps.mailConfigured ?? isMailConfigured())) {
    throw new Error("Email isn't set up yet. Add RESEND_API_KEY and EMAIL_FROM in Vercel, then redeploy.");
  }
  const to = normalizeEmail(deps.to);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("Enter a valid email address.");
  const now = (deps.now ?? (() => new Date()))();
  const rows = await db
    .select({ id: bills.id, jurisdiction: bills.jurisdiction, identifier: bills.identifier, title: bills.title, introducedDate: bills.introducedDate })
    .from(bills)
    .where(and(eq(bills.backfilled, false), eq(bills.hidden, false), gt(bills.firstSeenAt, new Date(now.getTime() - 7 * DAY))));
  const d = await composeDigest(db, now, deps.appUrl, rows);
  await (deps.sendMail ?? defaultSendMail)({ to: [to], ...d, subject: `[Test] ${d.subject}` });
  return { billCount: rows.length };
}
