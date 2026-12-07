import type { DB } from "@/db/types";
import { createLegiscanClient, type LegiscanClient } from "@/lib/legiscan/client";
import { runLegiscanCheck, type BackupSummary } from "./legiscan";
import { createBillPageExtractor, type BillPageExtractor } from "./firecrawl";
import { runWebsiteCheck, type WebsiteSummary } from "./website";

export type BackupsResult = { legiscan: BackupSummary | "no-key" | null; website: WebsiteSummary | "no-key" | null };

/** Runs after the morning Open States runs: LegiScan for every state, then the website backup for target states that are still down. */
export async function runBackups(opts: {
  db: DB;
  legiscan?: LegiscanClient | null;
  extract?: BillPageExtractor | null;
  now?: () => Date;
  force?: boolean;
  pageIds?: number[];
  skipLegiscan?: boolean;
}): Promise<BackupsResult> {
  const now = opts.now ?? (() => new Date());
  const startedAt = now().getTime();
  const legiscanKey = process.env.LEGISCAN_API_KEY;
  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  const legiscan = opts.legiscan !== undefined ? opts.legiscan : legiscanKey ? createLegiscanClient({ apiKey: legiscanKey }) : null;
  const extract = opts.extract !== undefined ? opts.extract : firecrawlKey ? createBillPageExtractor({ apiKey: firecrawlKey }) : null;

  const result: BackupsResult = { legiscan: null, website: null };
  if (!opts.skipLegiscan) {
    result.legiscan = legiscan ? await runLegiscanCheck({ db: opts.db, client: legiscan, now, budgetMs: 150_000, force: opts.force }) : "no-key";
  }
  // Whatever time is left (of ~220s) goes to the website backup.
  const left = Math.max(30_000, 220_000 - (now().getTime() - startedAt));
  result.website = extract
    ? await runWebsiteCheck({ db: opts.db, extract, now, budgetMs: left, pageIds: opts.pageIds })
    : "no-key";
  return result;
}
