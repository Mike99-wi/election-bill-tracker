import { and, eq } from "drizzle-orm";
import { bills, backupChecks, ingestCursors } from "@/db/schema";
import type { DB } from "@/db/types";
import type { LegiscanClient } from "@/lib/legiscan/client";
import { normalizeLegiscanBill } from "@/lib/legiscan/normalize";
import { JURISDICTIONS } from "@/lib/openstates/jurisdictions";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";
import { identifierKey } from "@/lib/bills/identifier";
import { stateCode } from "@/lib/states";
import { defaultBackfillSince } from "@/lib/ingest/run";

export type BackupSummary = {
  checked: string[];
  failed: { jurisdiction: string; error: string }[];
  skipped: string[];
  newBills: number;
  updated: number;
};

const DAY = 86_400_000;
const RECHECK_AFTER_MS = 20 * 60 * 60 * 1000;
/** LegiScan fills in for a state only once Open States hasn't completed a check for it in this long. */
export const OPENSTATES_DOWN_MS = 48 * 60 * 60 * 1000;
/** Bills older than this when first found by a backup aren't "new" in the Monday email. */
export const NEW_WINDOW_MS = 14 * DAY;

export async function recordCheck(db: DB, source: string, jurisdiction: string, at: Date, result: { error: string } | { found: number }) {
  const set =
    "error" in result
      ? { lastCheckedAt: at, lastError: result.error }
      : { lastCheckedAt: at, lastSuccessAt: at, lastError: null, lastFound: result.found };
  await db
    .insert(backupChecks)
    .values({ source, jurisdiction, ...set })
    .onConflictDoUpdate({ target: [backupChecks.source, backupChecks.jurisdiction], set });
}

/**
 * Backup for states where Open States has been down for 48 hours: reads the state's LegiScan bill list and saves
 * matching bills that aren't already on the site. Open States takes them over when it catches up.
 */
export async function runLegiscanCheck(deps: {
  db: DB;
  client: LegiscanClient;
  now?: () => Date;
  jurisdictions?: readonly string[];
  /** Only bills with activity on or after this date (default BACKFILL_SINCE, same as Open States). */
  since?: Date;
  budgetMs?: number;
  /** Cap on full-bill lookups per run, to stay well inside LegiScan's 30,000 a month. */
  maxLookups?: number;
  force?: boolean;
}): Promise<BackupSummary> {
  const { db, client } = deps;
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const budgetMs = deps.budgetMs ?? 200_000;
  const sinceDay = (deps.since ?? defaultBackfillSince()).toISOString().slice(0, 10);
  let lookupsLeft = deps.maxLookups ?? 300;
  const summary: BackupSummary = { checked: [], failed: [], skipped: [], newBills: 0, updated: 0 };

  const terms = await loadFilterTerms(db);
  const checks = new Map(
    (await db.select().from(backupChecks).where(eq(backupChecks.source, "legiscan"))).map((c) => [c.jurisdiction, c]),
  );
  const last = (j: string) => checks.get(j)?.lastCheckedAt?.getTime() ?? 0;
  // Only where it's needed: states whose Open States check hasn't succeeded in 48 hours (all of them when forced from Settings).
  const osOk = new Map((await db.select().from(ingestCursors)).map((c) => [c.jurisdiction, c.lastSuccessAt?.getTime() ?? 0]));
  const needed = (j: string) => deps.force || (osOk.get(j) ?? 0) < startedAt.getTime() - OPENSTATES_DOWN_MS;
  const ordered = [...(deps.jurisdictions ?? JURISDICTIONS)].filter(needed).sort((a, b) => last(a) - last(b));

  for (const jurisdiction of ordered) {
    if (!deps.force && last(jurisdiction) > startedAt.getTime() - RECHECK_AFTER_MS) continue;
    if (now().getTime() - startedAt.getTime() >= budgetMs || lookupsLeft <= 0) {
      summary.skipped.push(jurisdiction);
      continue;
    }
    try {
      const { session, bills: list } = await client.masterList(stateCode(jurisdiction));
      const windowStart = `${session.yearStart - 1}-11-01`;
      const windowEnd = `${session.yearEnd}-12-31`;
      const existing = await db
        .select({ id: bills.id, identifier: bills.identifier, introducedDate: bills.introducedDate })
        .from(bills)
        .where(eq(bills.jurisdiction, jurisdiction));
      const byKey = new Map<string, string>();
      for (const e of existing) {
        if (e.introducedDate >= windowStart && e.introducedDate <= windowEnd) byKey.set(identifierKey(e.identifier), e.id);
      }
      let found = 0;
      let cutShort = false;
      for (const entry of list) {
        const active = (entry.last_action_date || entry.status_date || "").slice(0, 10);
        if (!active || active < sinceDay) continue;
        const matched = matchBill({ title: entry.title, abstract: entry.description ?? null, subjects: [] }, terms);
        if (matched.length === 0) continue;
        const id = `legiscan:${entry.bill_id}`;
        const have = byKey.get(identifierKey(entry.number));
        if (have === id) {
          await db
            .update(bills)
            .set({ latestAction: entry.last_action ?? null, latestActionDate: entry.last_action_date?.slice(0, 10) ?? null, matchedTerms: matched, updatedAt: startedAt })
            .where(and(eq(bills.id, id)));
          summary.updated++;
          continue;
        }
        if (have) continue; // Open States (or the website backup) already has it.
        if (lookupsLeft <= 0) {
          cutShort = true;
          break;
        }
        lookupsLeft--;
        const fields = normalizeLegiscanBill(await client.getBill(entry.bill_id), startedAt.toISOString().slice(0, 10));
        await db
          .insert(bills)
          .values({
            id,
            ...fields,
            jurisdiction,
            source: "legiscan",
            matchedTerms: matched,
            firstSeenAt: now(),
            updatedAt: startedAt,
            backfilled: Date.parse(fields.introducedDate) < startedAt.getTime() - NEW_WINDOW_MS,
          })
          .onConflictDoNothing();
        byKey.set(identifierKey(entry.number), id);
        found++;
      }
      summary.newBills += found;
      if (cutShort) {
        // Leave it due so the rest is picked up next run.
        summary.skipped.push(jurisdiction);
        continue;
      }
      await recordCheck(db, "legiscan", jurisdiction, now(), { found });
      summary.checked.push(jurisdiction);
    } catch (e) {
      const error = (e as Error).message;
      summary.failed.push({ jurisdiction, error });
      await recordCheck(db, "legiscan", jurisdiction, now(), { error });
    }
  }
  return summary;
}
