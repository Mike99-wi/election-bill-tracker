import type { DB } from "@/db/types";
import { createLegiscanClient, type LegiscanClient } from "@/lib/legiscan/client";
import { runLegiscanCheck, type BackupSummary } from "./legiscan";
import { createBillPageExtractor, type BillPageExtractor } from "./firecrawl";
import { runWebsiteCheck, type WebsiteSummary } from "./website";
import { createArizonaLookup, refreshArizonaWebBills, type ArizonaLookup } from "./arizona";

export type BackupsResult = {
  legiscan: BackupSummary | "no-key" | null;
  website: WebsiteSummary | "no-key" | null;
  /** Arizona bills from the website backup re-checked against the legislature's own record. */
  arizona: { updated: number; failed: number } | null;
};

/** Runs after the morning Open States runs: LegiScan for every state, then the website backup for target states that are still down. */
export async function runBackups(opts: {
  db: DB;
  legiscan?: LegiscanClient | null;
  extract?: BillPageExtractor | null;
  now?: () => Date;
  force?: boolean;
  pageIds?: number[];
  skipLegiscan?: boolean;
  arizona?: ArizonaLookup;
}): Promise<BackupsResult> {
  const now = opts.now ?? (() => new Date());
  const startedAt = now().getTime();
  const legiscanKey = process.env.LEGISCAN_API_KEY;
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  const legiscan = opts.legiscan !== undefined ? opts.legiscan : legiscanKey ? createLegiscanClient({ apiKey: legiscanKey }) : null;
  const extract = opts.extract !== undefined ? opts.extract : firecrawlKey ? createBillPageExtractor({ apiKey: firecrawlKey }) : null;

  const arizona = opts.arizona ?? createArizonaLookup();

  const result: BackupsResult = { legiscan: null, website: null, arizona: null };
  if (!opts.skipLegiscan) {
    result.legiscan = legiscan ? await runLegiscanCheck({ db: opts.db, client: legiscan, now, budgetMs: 150_000, force: opts.force }) : "no-key";
  }
  // Whatever time is left (of ~220s) goes to the website backup.
  const left = Math.max(30_000, 220_000 - (now().getTime() - startedAt));
  result.website = extract
    ? await runWebsiteCheck({ db: opts.db, extract, now, budgetMs: left, pageIds: opts.pageIds, arizona })
    : "no-key";
  result.arizona = await refreshArizonaWebBills({ db: opts.db, lookup: arizona, now });
  return result;
}
