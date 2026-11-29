import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import { bills, digestRuns, ingestRuns, users } from "@/db/schema";
import type { DB } from "@/db/types";
import { sendMail as defaultSendMail, type SendMail } from "@/lib/mail/send";
import { buildDigest } from "./build";

export async function runDigest(deps: { db: DB; sendMail?: SendMail; now?: () => Date; appUrl: string }) {
  const { db } = deps;
  const sendMail = deps.sendMail ?? defaultSendMail;
  const now = (deps.now ?? (() => new Date()))();

  const [last] = await db.select().from(digestRuns).orderBy(desc(digestRuns.sentAt)).limit(1);
  const where = last
    ? and(eq(bills.backfilled, false), gt(bills.firstSeenAt, last.sentAt))
    : eq(bills.backfilled, false);
  const rows = await db
    .select({ id: bills.id, jurisdiction: bills.jurisdiction, identifier: bills.identifier, title: bills.title, introducedDate: bills.introducedDate })
    .from(bills)
    .where(where);

  const [lastIngest] = await db
    .select({ finishedAt: ingestRuns.finishedAt })
    .from(ingestRuns)
    .where(and(isNotNull(ingestRuns.finishedAt), isNull(ingestRuns.error)))
    .orderBy(desc(ingestRuns.finishedAt))
    .limit(1);

  const recipients = await db.select({ email: users.email }).from(users).where(eq(users.digestOptIn, true));
  const msg = buildDigest({ bills: rows, lastIngestAt: lastIngest?.finishedAt ?? null, appUrl: deps.appUrl });
  const to = recipients.map((r) => r.email);
  if (to.length) await sendMail({ to, ...msg });
  await db.insert(digestRuns).values({ sentAt: now, billCount: rows.length });
  return { sent: to.length > 0, billCount: rows.length };
}
