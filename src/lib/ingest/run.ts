import { and, eq, inArray, ne } from "drizzle-orm";
import { bills, ingestRuns, ingestCursors, digestRecipients } from "@/db/schema";
import type { DB } from "@/db/types";
import type { OSBill } from "@/lib/openstates/types";
import { normalizeBill } from "@/lib/openstates/normalize";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";
import { sameBill } from "@/lib/bills/identifier";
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
  client: {
    billsSince(j: string, since: Date, opts?: { startPage?: number; onPageDone?: (page: number) => void }): AsyncIterable<OSBill>;
  };
  now?: () => Date;
  jurisdictions?: readonly string[];
  backfillSince?: Date;
  sendMail?: SendMail;
  /** Defaults to whether a Resend key is set. Without email, problems are only shown in Settings. */
  mailConfigured?: boolean;
  /** Stop starting new jurisdictions after this long (default 220s: leaves room under Vercel Hobby's 300s limit for a slow last request and rate-limit pauses). */
  budgetMs?: number;
};

const OVERLAP_MS = 2 * 24 * 60 * 60 * 1000;
const ALERT_THRESHOLD = 5;
const DEFAULT_BUDGET_MS = Number(process.env.INGEST_BUDGET_MS) || 220_000;

export function defaultBackfillSince(): Date {
  return new Date(process.env.BACKFILL_SINCE || "2026-11-01");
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
    const cursors = new Map(cursorRows.map((c) => [c.jurisdiction, c]));
    // Unfinished scans first, then least recently checked (never-checked before all),
    // so runs cut short by the time limit keep making progress.
    const rank = (j: string) => {
      const c = cursors.get(j);
      return c?.nextPage ? -1 : (c?.lastSuccessAt?.getTime() ?? 0);
    };
    const ordered = [...jurisdictions].sort((a, b) => rank(a) - rank(b));
    for (const jurisdiction of ordered) {
      if (now().getTime() - startedAt.getTime() >= budgetMs) {
        summary.skipped.push(jurisdiction);
        continue;
      }
      const cursor = cursors.get(jurisdiction);
      const isBackfill = !cursor?.lastSuccessAt;
      const resuming = Boolean(cursor?.nextPage && cursor.pendingSince);
      const since = resuming
        ? cursor!.pendingSince!
        : cursor?.lastSuccessAt
          ? new Date(cursor.lastSuccessAt.getTime() - OVERLAP_MS)
          : backfillSince;
      const scanStartedAt = resuming ? (cursor!.pendingStartedAt ?? startedAt) : startedAt;
      const startPage = resuming ? cursor!.nextPage! : 1;
      let lastPageDone = startPage - 1;
      let outOfTime = false;
      // Bills a backup (LegiScan or a legislature's website) found first; Open States takes them over below.
      const backups = await db
        .select()
        .from(bills)
        .where(and(eq(bills.jurisdiction, jurisdiction), ne(bills.source, "openstates")));
      try {
        const pages = client.billsSince(jurisdiction, since, { startPage, onPageDone: (p) => (lastPageDone = p) });
        for await (const raw of pages) {
          if (now().getTime() - startedAt.getTime() >= budgetMs) {
            outOfTime = true;
            break;
          }
          const bill = normalizeBill(raw);
          const matched = matchBill(bill, terms);
          if (matched.length === 0) continue;
          summary.billsFound++;
          const existing = await db.select({ id: bills.id }).from(bills).where(eq(bills.id, bill.id));
          const absorbed = backups.filter((b) => sameBill(b, bill));
          const fields = {
            jurisdiction: bill.jurisdiction,
            session: bill.session,
            identifier: bill.identifier,
            title: bill.title,
            abstract: bill.abstract,
            sponsors: bill.sponsors,
            actions: bill.actions,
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
          // A backup copy keeps the team's notes and when the bill was first seen, so it isn't "new" twice.
          const carried = absorbed.length
            ? {
                firstSeenAt: new Date(Math.min(...absorbed.map((b) => b.firstSeenAt.getTime()))),
                backfilled: absorbed.every((b) => b.backfilled),
                hidden: absorbed.some((b) => b.hidden),
                favorite: absorbed.some((b) => b.favorite),
                hearingDate: absorbed.find((b) => b.hearingDate)?.hearingDate ?? null,
              }
            : null;
          await db
            .insert(bills)
            // A bill created before this window (seen because it was updated) isn't "new" for the digest.
            .values({ id: bill.id, ...fields, firstSeenAt: now(), backfilled: isBackfill || new Date(raw.created_at) < since, ...(carried ?? {}) })
            .onConflictDoUpdate({ target: bills.id, set: fields });
          if (absorbed.length) {
            await db.delete(bills).where(inArray(bills.id, absorbed.map((b) => b.id)));
            for (const b of absorbed) backups.splice(backups.indexOf(b), 1);
          }
          if (existing.length === 0 && !absorbed.length) summary.newBills++;
        }
        if (outOfTime) {
          // Remember where this scan got to; the next run continues from the first unfinished page.
          const pending = { pendingSince: since, pendingStartedAt: scanStartedAt, nextPage: lastPageDone + 1 };
          await db
            .insert(ingestCursors)
            .values({ jurisdiction, lastSuccessAt: cursor?.lastSuccessAt ?? null, ...pending })
            .onConflictDoUpdate({ target: ingestCursors.jurisdiction, set: pending });
          summary.skipped.push(jurisdiction);
          continue;
        }
        const done = { lastSuccessAt: scanStartedAt, pendingSince: null, pendingStartedAt: null, nextPage: null };
        await db
          .insert(ingestCursors)
          .values({ jurisdiction, ...done })
          .onConflictDoUpdate({ target: ingestCursors.jurisdiction, set: done });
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
    subject: "State Election Monitor: problem checking bills",
    text,
    html: `<pre style="font-family:inherit;white-space:pre-wrap">${text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</pre>`,
  });
}
