import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { bills, billPages, backupChecks, ingestCursors } from "@/db/schema";
import type { DB } from "@/db/types";
import { matchBill, loadFilterTerms } from "@/lib/filter/match";
import { identifierKey, sameBill, spacedIdentifier } from "@/lib/bills/identifier";
import { stateCode } from "@/lib/states";
import type { BillPageExtractor } from "./firecrawl";
import { TARGET_STATES } from "./pages";
import { NEW_WINDOW_MS } from "./legiscan";
import { arizonaFields, type ArizonaLookup } from "./arizona";

const HOUR = 3_600_000;
/** A state counts as down when neither Open States nor LegiScan has finished a check for it in this long. */
export const DOWN_AFTER_MS = 48 * HOUR;
const RECHECK_AFTER_MS = 20 * HOUR;

export type WebsiteSummary = { checked: number; found: number; failed: { name: string; error: string }[]; remaining: number; statesDown: string[] };

/** Target states where both Open States and LegiScan have gone quiet. */
export async function statesNeedingWebsiteBackup(db: DB, now: Date): Promise<string[]> {
  const cutoff = now.getTime() - DOWN_AFTER_MS;
  const targets = [...TARGET_STATES] as string[];
  const os = new Map((await db.select().from(ingestCursors).where(inArray(ingestCursors.jurisdiction, targets))).map((c) => [c.jurisdiction, c.lastSuccessAt]));
  const ls = new Map(
    (await db.select().from(backupChecks).where(and(eq(backupChecks.source, "legiscan"), inArray(backupChecks.jurisdiction, targets)))).map((c) => [
      c.jurisdiction,
      c.lastSuccessAt,
    ]),
  );
  const quiet = (d: Date | null | undefined) => !d || d.getTime() < cutoff;
  return targets.filter((s) => quiet(os.get(s)) && quiet(ls.get(s)));
}

/**
 * Firecrawl backup for the target states: reads each state's legislature pages, but only while
 * Open States and LegiScan are both down for that state (or when the team asks from Settings).
 */
export async function runWebsiteCheck(deps: {
  db: DB;
  extract: BillPageExtractor;
  now?: () => Date;
  budgetMs?: number;
  /** Check these pages now even if their state isn't down. */
  pageIds?: number[];
  force?: boolean;
  /** Looks up Arizona bills in the legislature's own API; without it Arizona bills keep what the page showed. */
  arizona?: ArizonaLookup;
}): Promise<WebsiteSummary> {
  const { db, extract } = deps;
  const now = deps.now ?? (() => new Date());
  const startedAt = now();
  const budgetMs = deps.budgetMs ?? 200_000;
  const force = deps.force || Boolean(deps.pageIds?.length);
  const statesDown = await statesNeedingWebsiteBackup(db, startedAt);
  const summary: WebsiteSummary = { checked: 0, found: 0, failed: [], remaining: 0, statesDown };

  const pages = await db
    .select()
    .from(billPages)
    .where(and(eq(billPages.active, true), deps.pageIds?.length ? inArray(billPages.id, deps.pageIds) : undefined))
    .orderBy(sql`${billPages.lastCheckedAt} asc nulls first`, asc(billPages.id));
  const due = pages.filter(
    (p) =>
      (TARGET_STATES as readonly string[]).includes(p.state) &&
      (force || (statesDown.includes(p.state) && (!p.lastCheckedAt || p.lastCheckedAt.getTime() < startedAt.getTime() - RECHECK_AFTER_MS))),
  );
  if (!due.length) return summary;

  const terms = await loadFilterTerms(db);
  for (let i = 0; i < due.length; i++) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) {
      summary.remaining = due.length - i;
      break;
    }
    const page = due[i];
    try {
      const extracted = await extract(page, startedAt, terms.include);
      const existing = await db
        .select({ id: bills.id, jurisdiction: bills.jurisdiction, identifier: bills.identifier, introducedDate: bills.introducedDate })
        .from(bills)
        .where(eq(bills.jurisdiction, page.state));
      let found = 0;
      for (const b of extracted) {
        const matched = matchBill({ title: b.title, abstract: null, subjects: [] }, terms);
        if (!matched.length) continue;
        // Arizona: take the link, dates, sponsors and committee from the legislature's own record.
        const az = page.state === "Arizona" && deps.arizona ? await deps.arizona(b.number, startedAt.getUTCFullYear()).catch(() => null) : null;
        // Never guess a date: a bill whose page shows no date can't be placed in a session, so it's left out.
        // A last-action date alone places it, but doesn't make it new (old bills get end-of-session actions).
        const knownIntroduced = az?.introducedDate ?? b.introducedDate ?? null;
        const introducedDate = knownIntroduced ?? b.lastActionDate;
        if (!introducedDate) continue;
        const id = `web:${stateCode(page.state)}:${identifierKey(b.number)}:${introducedDate.slice(0, 4)}`;
        const candidate = { jurisdiction: page.state, identifier: b.number, introducedDate };
        const other = existing.find((e) => e.id !== id && sameBill(e, candidate));
        if (other) continue; // already on the site from Open States or LegiScan
        const fields = {
          jurisdiction: page.state,
          session: introducedDate.slice(0, 4),
          identifier: spacedIdentifier(b.number),
          title: b.title,
          sponsors: b.sponsors.map((name, n) => ({ name, primary: n === 0 })),
          introducedDate,
          latestAction: b.lastAction,
          latestActionDate: b.lastActionDate,
          stateUrl: b.link ?? null,
          matchedTerms: matched,
          updatedAt: startedAt,
          ...(az ? arizonaFields(az) : {}),
        };
        await db
          .insert(bills)
          .values({ id, ...fields, source: "web", firstSeenAt: now(), backfilled: !knownIntroduced || Date.parse(introducedDate) < startedAt.getTime() - NEW_WINDOW_MS })
          .onConflictDoUpdate({ target: bills.id, set: fields });
        existing.push({ id, ...candidate });
        found++;
      }
      await db.update(billPages).set({ lastCheckedAt: now(), lastError: null, lastFound: found }).where(eq(billPages.id, page.id));
      summary.checked++;
      summary.found += found;
    } catch (e) {
      const error = (e as Error).message;
      summary.failed.push({ name: `${page.state}: ${page.name}`, error });
      await db.update(billPages).set({ lastCheckedAt: now(), lastError: error }).where(eq(billPages.id, page.id));
    }
  }
  return summary;
}
