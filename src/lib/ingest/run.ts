import { eq } from "drizzle-orm";
import { bills, ingestRuns, ingestCursors, digestRecipients } from "@/db/schema";
import type { DB } from "@/db/types";
import type { OSBill } from "@/lib/openstates/types";
import { normalizeBill } from "@/lib/openstates/normalize";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";
import { sendMail as defaultSendMail, isMailConfigured, type SendMail } from "@/lib/mail/send";

export type IngestSummary = {
  runId: number;
  succeeded: string[];
  failed: { jurisdiction: string; error: string }[];
  /** Not attempted because the time budget ran out; they go first next run. */
  skipped: string[];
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
  /** Defaults to whether a Resend key is set. Without email, problems are only shown in Settings. */
  mailConfigured?: boolean;
  /** Stop starting new jurisdictions after this long (default 270s, under Vercel Hobby's 300s limit). */
  budgetMs?: number;
};

const OVERLAP_MS = 2 * 24 * 60 * 60 * 1000;
const ALERT_THRESHOLD = 5;
const DEFAULT_BUDGET_MS = Number(process.env.INGEST_BUDGET_MS) || 270_000;

export function defaultBackfillSince(): Date {
  return new Date(process.env.BACKFILL_SINCE || "2026-09-01");
}

export async function runIngest(deps: IngestDeps): Promise<IngestSummary> {
  const { db, client } = deps;
  const now = deps.now ?? (() => new Date());
  const jurisdictions = deps.jurisdictions ?? JURISDICTIONS;
  const backfillSince = deps.backfillSince ?? defaultBackfillSince();
  const sendMail = deps.sendMail ?? defaultSendMail;
  const mailOn = deps.mailConfigured ?? isMailConfigured();
  const startedAt = now();

  const [run] = await db.insert(ingestRuns).values({ startedAt }).returning({ id: ingestRuns.id });
  const summary: IngestSummary = { runId: run.id, succeeded: [], failed: [], skipped: [], billsFound: 0, newBills: 0 };
  const budgetMs = deps.budgetMs ?? DEFAULT_BUDGET_MS;

  try {
    const terms = await loadFilterTerms(db);
    const cursorRows = await db.select().from(ingestCursors);
    const cursors = new Map(cursorRows.map((c) => [c.jurisdiction, c.lastSuccessAt]));

    // Least recently checked first (never-checked before all), so a run cut short by the budget
    // picks up where the last one stopped.
    const ordered = [...jurisdictions].sort(
      (a, b) => (cursors.get(a)?.getTime() ?? 0) - (cursors.get(b)?.getTime() ?? 0),
    );
    for (const jurisdiction of ordered) {
      if (now().getTime() - startedAt.getTime() >= budgetMs) {
        summary.skipped.push(jurisdiction);
        continue;
      }
      const cursor = cursors.get(jurisdiction);
      const isBackfill = !cursor;
      const since = cursor ? new Date(cursor.getTime() - OVERLAP_MS) : backfillSince;
      let outOfTime = false;
      try {
        for await (const raw of client.billsSince(jurisdiction, since)) {
          if (now().getTime() - startedAt.getTime() >= budgetMs) {
            outOfTime = true;
            break;
          }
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
            // A bill created before this window (seen because it was updated) isn't "new" for the digest.
            .values({ id: bill.id, ...fields, firstSeenAt: now(), backfilled: isBackfill || new Date(raw.created_at) < since })
            .onConflictDoUpdate({ target: bills.id, set: fields });
          if (existing.length === 0) summary.newBills++;
        }
        if (outOfTime) {
          summary.skipped.push(jurisdiction); // partial progress kept; cursor unchanged so it's retried
          continue;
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
      .set({ finishedAt: now(), succeeded: summary.succeeded, skipped: summary.skipped, failed: summary.failed, billsFound: summary.billsFound, newBills: summary.newBills })
      .where(eq(ingestRuns.id, run.id));

    if (summary.failed.length >= ALERT_THRESHOLD) {
      if (mailOn) await alertTeam(db, sendMail, `${summary.failed.length} of ${jurisdictions.length} states failed to load in today's run:\n\n${summary.failed.map((f) => `${f.jurisdiction}: ${f.error}`).join("\n")}\n\nThey will be retried on the next run.`);
    }
    return summary;
  } catch (e) {
    const message = (e as Error).message;
    await db.update(ingestRuns).set({ finishedAt: now(), error: message }).where(eq(ingestRuns.id, run.id));
    if (mailOn) await alertTeam(db, sendMail, `Today's bill ingest stopped with an error:\n\n${message}`).catch(() => {});
    throw e;
  }
}

/** Alerts go to ALERT_EMAIL (comma-separated) if set, otherwise to the digest recipients. */
async function alertTeam(db: DB, sendMail: SendMail, text: string) {
  const fromEnv = (process.env.ALERT_EMAIL ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  const to = fromEnv.length ? fromEnv : (await db.select({ email: digestRecipients.email }).from(digestRecipients)).map((r) => r.email);
  await sendMail({
    to,
    subject: "Bill tracker: ingest problem",
    text,
    html: `<pre style="font-family:inherit;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`,
  });
}
