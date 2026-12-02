import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { noticeSources, notices } from "@/db/schema";
import type { DB } from "@/db/types";
import type { ExtractedNotice, NoticeExtractor } from "./firecrawl";
import { loadFilterTerms, termRegex } from "@/lib/filter/match";

const DAY = 86_400_000;
const RECHECK_AFTER_MS = 6.5 * DAY;
const DEFAULT_BUDGET_MS = Number(process.env.NOTICES_BUDGET_MS) || 220_000;

/** The team tracks election administration only: campaign finance, lobbying and ethics notices are left out. */
const OUT_OF_SCOPE = /campaign[\s-]+financ|campaign fund|lobby|ethics commission|political contribution/i;
export const inScope = (n: ExtractedNotice) => !OUT_OF_SCOPE.test([n.title, n.summary, n.agency].filter(Boolean).join(" "));

/**
 * Pages like Alaska's notice board carry every department's notices, and the page reader sometimes lets
 * unrelated ones through. A notice is kept only if its title, summary, type or agency uses an election word:
 * these, plus the bill keywords from Settings.
 */
const ELECTION_WORDS = [
  "election", "elections", "ballot", "voter", "voting", "vote", "poll", "polling", "pollbook", "precinct",
  "recount", "canvass", "absentee", "electoral", "elector", "redistricting",
];

export function electionTest(keywords: string[]) {
  const patterns = [...new Set([...ELECTION_WORDS, ...keywords])].map(termRegex);
  return (n: Pick<ExtractedNotice, "title" | "summary" | "agency" | "noticeType">) => {
    const text = [n.title, n.summary, n.agency, n.noticeType].filter(Boolean).join(" ");
    return patterns.some((p) => p.test(text));
  };
}

export type NoticesSummary = { checked: number; found: number; failed: { name: string; error: string }[]; remaining: number };

export async function runNoticesCheck(deps: {
  db: DB;
  extract: NoticeExtractor;
  now?: () => Date;
  budgetMs?: number;
  force?: boolean;
  sourceIds?: number[];
}): Promise<NoticesSummary> {
  const { db, extract } = deps;
  const now = deps.now ?? (() => new Date());
  const budgetMs = deps.budgetMs ?? DEFAULT_BUDGET_MS;
  const startedAt = now();
  const dueBefore = new Date(startedAt.getTime() - RECHECK_AFTER_MS);
  const force = deps.force || Boolean(deps.sourceIds?.length);

  const due = await db
    .select()
    .from(noticeSources)
    .where(
      and(
        eq(noticeSources.active, true),
        force ? undefined : or(isNull(noticeSources.lastCheckedAt), lt(noticeSources.lastCheckedAt, dueBefore)),
        deps.sourceIds?.length ? inArray(noticeSources.id, deps.sourceIds) : undefined,
      ),
    )
    .orderBy(sql`${noticeSources.lastCheckedAt} asc nulls first`, asc(noticeSources.id));

  const terms = await loadFilterTerms(db);
  const isElection = electionTest(terms.include);
  const keep = (n: ExtractedNotice) => inScope(n) && isElection(n);

  // Clear out anything saved earlier that doesn't pass today's checks.
  const saved = await db.select().from(notices);
  const stale = saved.filter((r) => !keep({ ...r, publishedDate: null, commentDeadline: null, hearingDate: null, url: null }));
  if (stale.length) await db.delete(notices).where(inArray(notices.id, stale.map((r) => r.id)));

  const summary: NoticesSummary = { checked: 0, found: 0, failed: [], remaining: 0 };
  for (let i = 0; i < due.length; i++) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) {
      summary.remaining = due.length - i;
      break;
    }
    const source = due[i];
    try {
      const found = (await extract(source, now())).filter(keep);
      for (const n of found) {
        const { title, ...rest } = n;
        const fields = { ...rest, updatedAt: now() };
        await db
          .insert(notices)
          .values({ sourceId: source.id, title, ...fields, firstSeenAt: now() })
          .onConflictDoUpdate({ target: [notices.sourceId, notices.title], set: fields });
      }
      await db
        .update(noticeSources)
        .set({ lastCheckedAt: now(), lastError: null, lastFound: found.length })
        .where(eq(noticeSources.id, source.id));
      summary.checked++;
      summary.found += found.length;
    } catch (e) {
      const error = (e as Error).message;
      summary.failed.push({ name: source.name, error });
      await db.update(noticeSources).set({ lastError: error }).where(eq(noticeSources.id, source.id));
    }
  }
  return summary;
}
