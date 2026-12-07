import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { and, asc, eq, ne, sql, type SQL } from "drizzle-orm";
import { noticeSources, notices } from "@/db/schema";
import type { DB } from "@/db/types";
import { noticeCategory, type NoticeCategory } from "./present";

export type NoticeFilters = { today: string; state?: string; closed?: boolean; includeHidden?: boolean; type?: NoticeCategory; /** Leave out federal agencies (they have their own page). */ excludeState?: string };

/** Notices with no dates count as open for this long after they first appear. */
const UNDATED_OPEN_DAYS = 60;

/**
 * Open notices (comment deadline or hearing still ahead, or undated and recent), soonest first;
 * with closed=true, everything else, most recent first.
 */
export async function listNotices(db: DB, f: NoticeFilters) {
  const today = f.today;
  const open = sql`coalesce(${notices.commentDeadline} >= ${today} or ${notices.hearingDate} >= ${today} or (
    ${notices.commentDeadline} is null and ${notices.hearingDate} is null
    and ${notices.firstSeenAt} >= (${today}::date - ${UNDATED_OPEN_DAYS}::int)), false)`;
  const conds: SQL[] = [f.closed ? sql`not ${open}` : open];
  if (f.state) conds.push(eq(noticeSources.state, f.state));
  if (f.excludeState) conds.push(ne(noticeSources.state, f.excludeState));
  if (!f.includeHidden) conds.push(eq(notices.hidden, false));
  const next = sql`least(case when ${notices.hearingDate} >= ${today} then ${notices.hearingDate} end,
    case when ${notices.commentDeadline} >= ${today} then ${notices.commentDeadline} end)`;
  const last = sql`coalesce(${notices.commentDeadline}, ${notices.hearingDate}, ${notices.firstSeenAt}::date)`;
  const rows = await db
    .select({ notice: notices, source: noticeSources })
    .from(notices)
    .innerJoin(noticeSources, eq(noticeSources.id, notices.sourceId))
    .where(and(...conds))
    .orderBy(...(f.closed ? [sql`${last} desc`] : [sql`${next} asc nulls last`, sql`${notices.firstSeenAt} desc`]), asc(notices.id));
  return rows
    .map((r) => ({ ...r.notice, source: r.source, category: noticeCategory(r.notice.noticeType, r.notice.title) }))
    .filter((r) => !f.type || r.category === f.type);
}

export async function listNoticeStates(db: DB): Promise<string[]> {
  const rows = await db.selectDistinct({ s: noticeSources.state }).from(noticeSources).where(ne(noticeSources.state, "Federal")).orderBy(asc(noticeSources.state));
  return rows.map((r) => r.s);
}

/**
 * For the Monday email: visible notices found since newSince that aren't already closed, plus those whose comment deadline or hearing
 * falls between today and until (inclusive). Dated ones first, soonest first.
 */
export async function listDigestNotices(db: DB, w: { today: string; until: string; newSince: Date }) {
  const inWindow = (c: AnyPgColumn) => sql`(${c} >= ${w.today} and ${c} <= ${w.until})`;
  const next = sql`least(case when ${inWindow(notices.hearingDate)} then ${notices.hearingDate} end,
    case when ${inWindow(notices.commentDeadline)} then ${notices.commentDeadline} end)`;
  const rows = await db
    .select({ notice: notices, source: noticeSources })
    .from(notices)
    .innerJoin(noticeSources, eq(noticeSources.id, notices.sourceId))
    .where(
      and(
        eq(notices.hidden, false),
        sql`(${inWindow(notices.hearingDate)} or ${inWindow(notices.commentDeadline)} or (${notices.firstSeenAt} >= ${w.newSince} and (
          ${notices.commentDeadline} >= ${w.today} or ${notices.hearingDate} >= ${w.today}
          or (${notices.commentDeadline} is null and ${notices.hearingDate} is null))))`,
      ),
    )
    .orderBy(sql`${next} asc nulls last`, asc(notices.id));
  return rows.map((r) => ({ ...r.notice, source: r.source }));
}
