import { eq, inArray } from "drizzle-orm";
import { bills, triage, ingestRuns, ingestCursors, users } from "@/db/schema";
import type { DB } from "@/db/types";
import type { OSBill } from "@/lib/openstates/types";
import { normalizeBill } from "@/lib/openstates/normalize";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";
import { sendMail as defaultSendMail, type SendMail } from "@/lib/mail/send";

export type IngestSummary = {
  runId: number;
  succeeded: string[];
  failed: { jurisdiction: string; error: string }[];
  billsFound: number;
  newBills: number;
};

export type IngestDeps = {
  db: DB;
  client: { billsSince(j: string, since: Date): AsyncIterable<OSBill> };
  now?: () => Date;
  jurisdictions?: readonly string[];
  backfillSince?: Date;
  sendMail?: SendMail;
};

const OVERLAP_MS = 2 * 24 * 60 * 60 * 1000;
const ALERT_THRESHOLD = 5;

export function defaultBackfillSince(): Date {
  return new Date(process.env.BACKFILL_SINCE || "2026-11-01");
}

export async function runIngest(deps: IngestDeps): Promise<IngestSummary> {
  const { db, client } = deps;
  const now = deps.now ?? (() => new Date());
  const jurisdictions = deps.jurisdictions ?? JURISDICTIONS;
  const backfillSince = deps.backfillSince ?? defaultBackfillSince();
  const sendMail = deps.sendMail ?? defaultSendMail;
  const startedAt = now();

  const [run] = await db.insert(ingestRuns).values({ startedAt }).returning({ id: ingestRuns.id });
  const summary: IngestSummary = { runId: run.id, succeeded: [], failed: [], billsFound: 0, newBills: 0 };

  try {
    const terms = await loadFilterTerms(db);
    const cursorRows = await db.select().from(ingestCursors);
    const cursors = new Map(cursorRows.map((c) => [c.jurisdiction, c.lastSuccessAt]));

    for (const jurisdiction of jurisdictions) {
      const cursor = cursors.get(jurisdiction);
      const isBackfill = !cursor;
      const since = cursor ? new Date(cursor.getTime() - OVERLAP_MS) : backfillSince;
      try {
        for await (const raw of client.billsSince(jurisdiction, since)) {
          const bill = normalizeBill(raw);
          const matched = matchBill(bill, terms);
          if (matched.length === 0) continue;
          summary.billsFound++;
          const existing = await db.select({ id: bills.id }).from(bills).where(eq(bills.id, bill.id));
          const fields = {
            jurisdiction: bill.jurisdiction,
            session: bill.session,
            identifier: bill.identifier,
            title: bill.title,
            abstract: bill.abstract,
            sponsors: bill.sponsors,
            introducedDate: bill.introducedDate,
            latestAction: bill.latestAction,
            latestActionDate: bill.latestActionDate,
            committee: bill.committee,
            openstatesUrl: bill.openstatesUrl,
            stateUrl: bill.stateUrl,
            textUrl: bill.textUrl,
            matchedTerms: matched,
            updatedAt: startedAt,
          };
          await db
            .insert(bills)
            .values({ id: bill.id, ...fields, firstSeenAt: startedAt, backfilled: isBackfill })
            .onConflictDoUpdate({ target: bills.id, set: fields });
          await db.insert(triage).values({ billId: bill.id }).onConflictDoNothing();
          if (existing.length === 0) summary.newBills++;
        }
        await db
          .insert(ingestCursors)
          .values({ jurisdiction, lastSuccessAt: startedAt })
          .onConflictDoUpdate({ target: ingestCursors.jurisdiction, set: { lastSuccessAt: startedAt } });
        summary.succeeded.push(jurisdiction);
      } catch (e) {
        summary.failed.push({ jurisdiction, error: (e as Error).message });
      }
    }

    await db
      .update(ingestRuns)
      .set({ finishedAt: now(), succeeded: summary.succeeded, failed: summary.failed, billsFound: summary.billsFound, newBills: summary.newBills })
      .where(eq(ingestRuns.id, run.id));

    if (summary.failed.length >= ALERT_THRESHOLD) {
      await alertAdmins(db, sendMail, `${summary.failed.length} of ${jurisdictions.length} states failed to load in today's run:\n\n${summary.failed.map((f) => `${f.jurisdiction}: ${f.error}`).join("\n")}\n\nThey will be retried on the next run.`);
    }
    return summary;
  } catch (e) {
    const message = (e as Error).message;
    await db.update(ingestRuns).set({ finishedAt: now(), error: message }).where(eq(ingestRuns.id, run.id));
    await alertAdmins(db, sendMail, `Today's bill ingest stopped with an error:\n\n${message}`).catch(() => {});
    throw e;
  }
}

async function alertAdmins(db: DB, sendMail: SendMail, text: string) {
  const admins = await db.select({ email: users.email }).from(users).where(inArray(users.role, ["admin"]));
  await sendMail({
    to: admins.map((a) => a.email),
    subject: "Bill tracker: ingest problem",
    text,
    html: `<pre style="font-family:inherit;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`,
  });
}
