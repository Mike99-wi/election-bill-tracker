import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { meetingSources, meetings } from "@/db/schema";
import type { DB } from "@/db/types";
import type { MeetingExtractor } from "./firecrawl";
import { loadFilterTerms } from "@/lib/filter/match";
import { electionTest } from "@/lib/filter/election";

const DAY = 86_400_000;
/** A source is due again ~6.5 days after its last check, so daily runs give weekly checks. */
const RECHECK_AFTER_MS = 6.5 * DAY;
const KEEP_PAST_DAYS = 30;
/** Placeholder older checks saved when a county board's agenda wasn't visible; it isn't evidence of election items. */
const LEGACY_PLACEHOLDER = /agenda not shown;? check for election items\.?/i;
/** Calendar entries that aren't meetings: deadlines, notes, closures, election days and the like. */
const NOT_A_MEETING =
  /\b(deadline|last day|notes?|reminder|office (?:closed|hours)|closed|closure|holiday|observed|training|registration|application|drop[- ]?box|early voting|mail[- ]in ballot|absentee ballot|polls? (?:open|close)|election day)\b|^\s*(?:(?:general|primary|municipal|special|presidential)\s+)+(?:election|primary)\s*$/i;
/** Words that mark a real meeting even when one of the words above appears (e.g. "Pre-canvass of mail-in ballots"). */
const MEETING_WORDS = /\b(meeting|hearing|canvass|recount|session|board|commission|certif\w*|computation|adjudication)\b/i;

export function looksLikeMeeting(title: string): boolean {
  return !NOT_A_MEETING.test(title) || MEETING_WORDS.test(title);
}

const DEFAULT_BUDGET_MS = Number(process.env.MEETINGS_BUDGET_MS) || 220_000;

export type MeetingsSummary = {
  checked: number;
  found: number;
  failed: { name: string; error: string }[];
  /** Due sources not reached this run because time ran out; they go first next run. */
  remaining: number;
};

export async function runMeetingsCheck(deps: {
  db: DB;
  extract: MeetingExtractor;
  now?: () => Date;
  budgetMs?: number;
  /** Check every active source now, regardless of when it was last checked. */
  force?: boolean;
  sourceIds?: number[];
}): Promise<MeetingsSummary> {
  const { db, extract } = deps;
  const now = deps.now ?? (() => new Date());
  const budgetMs = deps.budgetMs ?? DEFAULT_BUDGET_MS;
  const startedAt = now();
  const dueBefore = new Date(startedAt.getTime() - RECHECK_AFTER_MS);

  const due = await db
    .select()
    .from(meetingSources)
    .where(
      and(
        eq(meetingSources.active, true),
        deps.force ? undefined : or(isNull(meetingSources.lastCheckedAt), lt(meetingSources.lastCheckedAt, dueBefore)),
        deps.sourceIds?.length ? inArray(meetingSources.id, deps.sourceIds) : undefined,
      ),
    )
    .orderBy(sql`${meetingSources.lastCheckedAt} asc nulls first`, asc(meetingSources.id));

  // County boards ("general") meet about everything; keep their meetings only when the title or agenda
  // items are about elections. Election boards' meetings are all kept.
  const isElection = electionTest((await loadFilterTerms(db)).include);
  const generalIds = new Set(
    (await db.select({ id: meetingSources.id }).from(meetingSources).where(eq(meetingSources.kind, "general"))).map((r) => r.id),
  );
  const keep = (sourceId: number, m: { title: string; electionItems: string | null }) =>
    looksLikeMeeting(m.title) && (!generalIds.has(sourceId) || isElection(m.title, m.electionItems?.replace(LEGACY_PLACEHOLDER, "")));
  const saved = await db.select({ id: meetings.id, sourceId: meetings.sourceId, title: meetings.title, electionItems: meetings.electionItems }).from(meetings);
  const stale = saved.filter((r) => !keep(r.sourceId, r));
  if (stale.length) await db.delete(meetings).where(inArray(meetings.id, stale.map((r) => r.id)));

  const summary: MeetingsSummary = { checked: 0, found: 0, failed: [], remaining: 0 };
  for (let i = 0; i < due.length; i++) {
    if (now().getTime() - startedAt.getTime() >= budgetMs) {
      summary.remaining = due.length - i;
      break;
    }
    const source = due[i];
    try {
      const today = now();
      const cutoff = new Date(today.getTime() - KEEP_PAST_DAYS * DAY).toISOString().slice(0, 10);
      const found = (await extract(source, today)).filter((m) => m.date >= cutoff && keep(source.id, m));
      for (const m of found) {
        const fields = {
          time: m.time,
          location: m.location,
          agendaUrl: m.agendaUrl,
          detailUrl: m.detailUrl,
          electionItems: m.electionItems,
          updatedAt: now(),
        };
        await db
          .insert(meetings)
          .values({ sourceId: source.id, title: m.title, date: m.date, ...fields, firstSeenAt: now() })
          .onConflictDoUpdate({ target: [meetings.sourceId, meetings.date, meetings.title], set: fields });
      }
      await db
        .update(meetingSources)
        .set({ lastCheckedAt: now(), lastError: null, lastFound: found.length })
        .where(eq(meetingSources.id, source.id));
      summary.checked++;
      summary.found += found.length;
    } catch (e) {
      const error = (e as Error).message;
      summary.failed.push({ name: source.name, error });
      await db.update(meetingSources).set({ lastError: error }).where(eq(meetingSources.id, source.id));
    }
  }
  return summary;
}
