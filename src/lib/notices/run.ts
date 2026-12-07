import { and, asc, eq, gte, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { noticeSources, notices } from "@/db/schema";
import type { DB } from "@/db/types";
import type { CommentReader, ExtractedNotice, NoticeExtractor } from "./firecrawl";
import { loadFilterTerms } from "@/lib/filter/match";
import { electionTest } from "@/lib/filter/election";
import { FEDERAL } from "@/lib/federal/register";
export { electionTest };

const DAY = 86_400_000;
const RECHECK_AFTER_MS = 6.5 * DAY;
const DEFAULT_BUDGET_MS = Number(process.env.NOTICES_BUDGET_MS) || 220_000;

/** The team tracks election administration only: campaign finance, lobbying and ethics notices are left out. */
const OUT_OF_SCOPE = /campaign[\s-]+financ|campaign fund|lobby|ethics commission|political contribution/i;
export const inScope = (n: ExtractedNotice) => !OUT_OF_SCOPE.test([n.title, n.summary, n.agency].filter(Boolean).join(" "));

export type NoticesSummary = { checked: number; found: number; failed: { name: string; error: string }[]; remaining: number; detailsRead: number };

/** At most this many notices are opened per run for comment details (a few Firecrawl credits each). */
const MAX_DETAIL_READS = 8;
/** Re-read an open notice's details this often, in case the agency updates them. */
const DETAILS_RECHECK_MS = 14 * DAY;

export async function runNoticesCheck(deps: {
  db: DB;
  extract: NoticeExtractor;
  /** Opens each open notice for how to comment. Left out in older tests; skipped then. */
  readDetails?: CommentReader;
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
  // Federal sources are the election agencies themselves (the FEC included), so everything they publish is kept.
  const federalIds = new Set(
    (await db.select({ id: noticeSources.id }).from(noticeSources).where(eq(noticeSources.state, FEDERAL))).map((r) => r.id),
  );
  const keepFor = (sourceId: number) => (n: ExtractedNotice) =>
    federalIds.has(sourceId) || (inScope(n) && isElection(n.title, n.summary, n.agency, n.noticeType));

  // Clear out anything saved earlier that doesn't pass today's checks.
  const saved = await db.select().from(notices);
  const stale = saved.filter((r) => !keepFor(r.sourceId)({ ...r, publishedDate: null, commentDeadline: null, hearingDate: null, url: null }));
  if (stale.length) await db.delete(notices).where(inArray(notices.id, stale.map((r) => r.id)));

  const summary: NoticesSummary = { checked: 0, found: 0, failed: [], remaining: 0, detailsRead: 0 };
  for (let i = 0; i < due.length; i++) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) {
      summary.remaining = due.length - i;
      break;
    }
    const source = due[i];
    try {
      const found = (await extract(source, now())).filter(keepFor(source.id));
      for (const n of found) {
        const { title, fromRegister, commentUrl, commentTime, ...rest } = n;
        // The Federal Register already says how to comment, so the notice isn't opened later.
        const register = fromRegister ? { commentUrl: commentUrl ?? null, commentTime: commentTime ?? null, detailsCheckedAt: now() } : {};
        // A list page often leaves dates out that the notice itself gave us; don't wipe them.
        const fields = {
          ...rest,
          commentDeadline: rest.commentDeadline ?? sql`${notices.commentDeadline}`,
          hearingDate: rest.hearingDate ?? sql`${notices.hearingDate}`,
          ...register,
          updatedAt: now(),
        };
        await db
          .insert(notices)
          .values({ sourceId: source.id, title, ...rest, ...register, updatedAt: now(), firstSeenAt: now() })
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
  if (deps.readDetails && now().getTime() - startedAt.getTime() < budgetMs) {
    summary.detailsRead = await readCommentDetails(db, deps.readDetails, now, startedAt, budgetMs);
  }
  return summary;
}

/**
 * Opens notices that are still open for comment (or have a hearing ahead) and saves how to comment:
 * deadline time, how and where to send comments, email, online form and hearing details.
 */
async function readCommentDetails(db: DB, read: CommentReader, now: () => Date, startedAt: Date, budgetMs: number): Promise<number> {
  const today = startedAt.toISOString().slice(0, 10);
  const recheckBefore = new Date(startedAt.getTime() - DETAILS_RECHECK_MS);
  const open = await db
    .select()
    .from(notices)
    .where(
      and(
        isNotNull(notices.url),
        or(gte(notices.commentDeadline, today), gte(notices.hearingDate, today), and(isNull(notices.commentDeadline), isNull(notices.hearingDate))),
        or(isNull(notices.detailsCheckedAt), lt(notices.detailsCheckedAt, recheckBefore)),
      ),
    )
    .orderBy(sql`${notices.detailsCheckedAt} asc nulls first`, sql`${notices.commentDeadline} asc nulls last`)
    .limit(MAX_DETAIL_READS);
  let read_ = 0;
  for (const n of open) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) break;
    try {
      const d = await read(n.url!, n.title, startedAt);
      await db
        .update(notices)
        .set({
          commentTime: d.commentTime,
          commentHow: d.commentHow,
          commentEmail: d.commentEmail,
          commentUrl: d.commentUrl,
          hearingDetails: d.hearingDetails,
          // The notice itself is the better source for dates; keep the list's dates when it doesn't say.
          commentDeadline: d.commentDeadline ?? n.commentDeadline,
          hearingDate: d.hearingDate ?? n.hearingDate,
          detailsCheckedAt: now(),
        })
        .where(eq(notices.id, n.id));
      read_++;
    } catch {
      // Try again on a later run; mark it so one broken link doesn't block the rest.
      await db.update(notices).set({ detailsCheckedAt: now() }).where(eq(notices.id, n.id));
    }
  }
  return read_;
}
